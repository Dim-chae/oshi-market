import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {setTimeout} from 'node:timers/promises';
import {cartOrderInspectSql} from '../../scripts/cart-order-setup.mjs';
const container=`oshi-cart-orders-${process.pid}`;
const buyer='00000000-0000-0000-0000-000000000002',owner='00000000-0000-0000-0000-000000000003';
const seller='00000000-0000-0000-0000-000000000010',secondSeller='00000000-0000-0000-0000-000000000020';
const listing='00000000-0000-0000-0000-000000001000',secondListing='00000000-0000-0000-0000-000000002000';
const request='00000000-0000-0000-0000-000000003000';
const args=['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'];
const sql=input=>execFileSync('docker',args,{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
const file=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const identity=uid=>`reset role;select set_config('request.jwt.claim.sub','${uid}',true);set local role authenticated;`;
const quote=x=>`'${x.replaceAll("'","''")}'`;
const rejected=q=>`select test_rejected(${quote(q)});`;
const group=(sellerId=seller,listingId=listing)=>({p_seller_id:sellerId,p_listing_ids:[listingId],p_ship_method:'normal',p_name:'테스트 구매자',p_phone:'01012345678',p_address:'서울 중구 세종대로 110',p_pickup_chain:null,p_pickup_store:null});
const call=(groups=[group()],id=request,method='direct')=>`select public.place_cart_order('${id}',${quote(JSON.stringify(groups))}::jsonb,${quote(method)})`;
const tx=body=>sql(`begin;${body}rollback;`);
before(async()=>{
 execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let i=0;i<60;i++){try{sql('select 1');break;}catch(e){if(i===59)throw e;await setTimeout(250);}}
 sql(file('./bootstrap.sql'));sql(file('./direct-payment-fixture.sql'));sql(file('../../supabase/021_quantity.sql'));
 sql('update listings set quantity=5;');sql(file('../../supabase/025_claim_note_dedupe.sql'));
 sql('create trigger orders_notify after update on orders for each row execute function notify_order();');
 sql(file('../../supabase/041_order_shipping_validation.sql'));sql(file('../../supabase/043_direct_payment_stages.sql'));
 sql(`insert into sellers(id,user_id,ship_fees,store_chains) values('${secondSeller}','00000000-0000-0000-0000-000000000004','{"normal":2000}',array['gs']);
 insert into listings(id,seller_id,price,quantity,status,ship_methods,ship_fees,title) values('${secondListing}','${secondSeller}',20000,1,'active',array['normal'],'{}','두 번째 매물');`);
 sql(file('../../supabase/057_atomic_cart_orders.sql'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});
test('deployment inspection verifies real schema and restricted permissions',()=>{
 const state=JSON.parse(sql(`select row_to_json(state) from (${cartOrderInspectSql}) state;`).trim());
 assert.deepEqual(state,{prerequisites:true,table_exists:true,function_exists:true,secure:true});
});
test('all seller orders and reservations commit together with server calculated totals',()=>{
 tx(`${identity(buyer)} ${call([group(),group(secondSeller,secondListing)])};reset role;
 select test_assert((select cardinality(order_ids)=2 from cart_order_requests),'two orders');
 select test_assert((select quantity=4 from listings where id='${listing}'),'first reserved once');
 select test_assert((select quantity=0 and status='reserved' from listings where id='${secondListing}'),'last stock reserved');
 select test_assert((select sum(total)=35800 from orders where id=any((select order_ids from cart_order_requests)::uuid[])),'server prices and shipping');`);
});
test('failure on a later seller rolls back earlier orders, stock and request marker',()=>{
 tx(`${identity(buyer)} ${rejected(call([group(),group(secondSeller,'00000000-0000-0000-0000-000000009999')]))}reset role;
 select test_assert((select count(*)=2 from orders),'no partial orders');
 select test_assert((select quantity=5 from listings where id='${listing}'),'no partial stock decrement');
 select test_assert((select count(*)=0 from cart_order_requests),'retry can succeed after known rejection');`);
});
test('retry after response loss returns original orders even when stock has become unavailable',()=>{
 tx(`${identity(buyer)} ${call([group(secondSeller,secondListing)])};${call([group(secondSeller,secondListing)])};reset role;
 select test_assert((select count(*)=3 from orders),'one new order despite retry');
 select test_assert((select quantity=0 from listings where id='${secondListing}'),'reserved once');`);
});
test('same key cannot be reused with changed recipient, cart or payment method',()=>{
 tx(`${identity(buyer)} ${call()};
 ${rejected(call([{...group(),p_name:'다른 이름'}]))}
 ${rejected(call([group(secondSeller,secondListing)]))}
 ${rejected(call([group()],request,'safe'))}`);
});
test('unauthenticated and direct table writes are denied; buyer scope prevents leaking prior results',()=>{
 tx(`set local role anon;${rejected(call())}${identity(owner)}${rejected(call())}
 ${identity(buyer)}${call()};
 ${rejected('select * from public.cart_order_requests')}
 ${rejected(`update public.cart_order_requests set order_ids='{}'`)}
 ${identity(owner)}${rejected(call())}`);
});
test('malformed, duplicate, empty or oversized groups fail before any order commits',()=>{
 for(const groups of [[],{},[group(),group()],[group(),group(seller.replaceAll('-',''))],[{...group(),p_listing_ids:[]}],[{...group(),p_listing_ids:[listing,listing]}],[{...group(),p_listing_ids:'invalid'}],Array(21).fill(group())]){
  tx(`${identity(buyer)}${rejected(call(groups))}reset role;select test_assert((select count(*)=0 from cart_order_requests),'invalid batch rollback');`);
 }
});
test('two simultaneous retries share one committed set of orders',async()=>{
 function concurrent(input){return new Promise((resolve,reject)=>{const child=spawn('docker',args);let output='',error='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>error+=d);child.on('error',reject);child.on('close',code=>code?reject(Error(error)):resolve(output));child.stdin.end(input);});}
 const input=`begin;${identity(buyer)}${call([group(secondSeller,secondListing)])};select pg_sleep(0.2);commit;`;
 const [a,b]=await Promise.all([concurrent(input),concurrent(input)]);
 assert.equal(a.match(/\{[\da-f-]+\}/)?.[0],b.match(/\{[\da-f-]+\}/)?.[0]);
 assert.equal(sql('select count(*) from cart_order_requests;').trim(),'1');
 assert.equal(sql(`select count(*) from orders where seller_id='${secondSeller}';`).trim(),'1');
});
