import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import {directCheckoutInspectSql} from '../../scripts/direct-checkout-setup.mjs';
import {claimRefundInspectSql} from '../../scripts/claim-refund-setup.mjs';

const container = `oshi-pg-refunds-${process.pid}`;
const buyer = '00000000-0000-0000-0000-000000000002';
const owner = '00000000-0000-0000-0000-000000000003';
const other = '00000000-0000-0000-0000-000000000004';
const seller = '00000000-0000-0000-0000-000000000010';
const listing = '00000000-0000-0000-0000-000000001000';
const id = "current_setting('test.order')::uuid";
const identity = (uid) => `reset role; select set_config('request.jwt.claim.sub','${uid}',true); set local role authenticated;`;
const quote = value => `'${value.replaceAll("'", "''")}'`;
const rejected = query => `select test_rejected(${quote(query)});`;
function sql(input) { return execFileSync('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}); }
const tx = body => sql(`begin; ${body} rollback;`);
const create = (method='direct',ship='normal') => `${identity(buyer)} select set_config('test.order',place_order('${seller}',array['${listing}']::uuid[],'${ship}','${method}','홍길동','01012345678',${ship==='normal'?"'서울 중구 세종대로 110'":"''"},${ship==='normal'?'null,null':"'gs','테스트점'"})::text,true);`;
const accept = `${identity(owner)} select respond_order(${id},true);`;
const report = `${identity(buyer)} select report_direct_payment(${id});`;
const confirm = `${identity(owner)} select confirm_direct_payment(${id});`;
const file = path => readFileSync(new URL(path,import.meta.url),'utf8');

before(async () => {
  execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
  for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
  sql(file('./bootstrap.sql'));
  sql(file('./direct-payment-fixture.sql'));
  sql(file('../../supabase/021_quantity.sql'));
  sql("update listings set quantity=5;");
  sql("alter table orders add constraint orders_status_check check(status in ('paid','accepted','shipped','completed','claimed','returned','cancelled','expired','declined'));");
  sql(file('../../supabase/024_claims.sql'));
  sql(file('../../supabase/025_claim_note_dedupe.sql'));
  sql('create trigger orders_notify after update on orders for each row execute function notify_order();');
  sql(file('../../supabase/041_order_shipping_validation.sql'));
  sql(file('../../supabase/043_direct_payment_stages.sql'));
  sql("create role service_role bypassrls;");
  sql(file('../../supabase/047_test_payment_sessions.sql'));
  sql(file('../../supabase/048_payment_refunds.sql'));
  sql(file('../../supabase/057_atomic_cart_orders.sql'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});

const request='00000000-0000-0000-0000-000000000200';
const groups=JSON.stringify([{p_seller_id:seller,p_listing_ids:[listing],p_ship_method:'normal',p_name:'홍길동',p_phone:'01012345678',p_address:'서울 중구 세종대로 110',p_pickup_chain:null,p_pickup_store:null}]);
const begin=`${identity(buyer)} select set_config('test.session',begin_test_payment('${request}','${groups}')::text,true);`;
const sid="current_setting('test.session')::uuid";
const operation=(a,key='null')=>`reset role; select test_payment_operation(${sid},'${buyer}','${a}',${key});`;
const approved=`${begin} ${operation('confirm',"'pg-key'")} ${operation('confirmed')}
 select set_config('test.order',(select id::text from orders where test_payment_session_id=${sid}),true);`;
const rid="current_setting('test.refund')::uuid";
const queue=(kind,who=buyer)=>`${identity(who)} select set_config('test.refund',request_pg_refund(${id},'${kind}')::text,true);`;
const claim=`reset role; select pg_refund_operation(${rid},'claim');`;
const finish=`reset role; select pg_refund_operation(${rid},'finish','pg-transaction');`;
const directGuard=file('../../supabase/058_direct_checkout_only.sql').replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'');
const receiptGuard=file('../../supabase/059_direct_claim_refund_receipt.sql').replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'');
const directClaim=`${create()}${accept}${report}${confirm}${identity(owner)}select ship_order(${id},'택배','123');
 ${identity(buyer)}select file_claim(${id},'grade','상태 불일치',array['https://example.test/item-photo']);`;
const partialAgreement=`${identity(owner)}select respond_claim(${id},'refund',3000);${identity(buyer)}select answer_refund(${id},true);`;
test('direct refund readiness detects old and new function bodies and permissions',()=>{
 tx(`${directGuard}select test_assert((select prerequisites and previous_ready and column_count=0 and function_count=0 from (${claimRefundInspectSql}) readiness),'previous wrappers verified');
 ${receiptGuard}select test_assert((select secure and column_count=3 and function_count=2 from (${claimRefundInspectSql}) readiness),'receipt wrappers verified');`);
});
test('direct partial refund agreement and seller report do not complete the order before buyer receipt',()=>{
 tx(`${directGuard}${receiptGuard}${directClaim}${partialAgreement}reset role;
 select test_assert((select status='claimed' and completed_at is null from orders where id=${id}),'agreement is not refund');
 select test_assert((select status='refund_pending' and resolved_at is null from claims where order_id=${id}),'await seller transfer');
 ${identity(owner)}select report_direct_claim_refund(${id});reset role;
 select test_assert((select status='claimed' from orders where id=${id}),'seller report is not receipt');
 ${identity(buyer)}select confirm_direct_claim_refund(${id});reset role;
 select test_assert((select status='completed' from orders where id=${id}),'buyer confirms receipt');
 select test_assert((select status='resolved' and refund_reported_at is not null and refund_received_at is not null from claims where order_id=${id}),'receipt recorded');`);
});
test('direct return inventory stays reserved until refund receipt and is restored only once',()=>{
 tx(`${directGuard}${receiptGuard}${directClaim}${identity(owner)}select respond_claim(${id},'return',null);
 ${identity(buyer)}select ship_return(${id},'택배 123456');${identity(owner)}select confirm_return(${id});reset role;
 select test_assert((select quantity=4 from listings where id='${listing}'),'return receipt has not restored inventory');
 select test_assert((select refund_amount=13800 and direct_refund_kind='return' and status='refund_pending' from claims where order_id=${id}),'full agreed refund');
 ${identity(owner)}select report_direct_claim_refund(${id});${identity(buyer)}select confirm_direct_claim_refund(${id});
 ${rejected(`select confirm_direct_claim_refund(${id})`)}reset role;
 select test_assert((select status='returned' from orders where id=${id}),'returned only after refund');
 select test_assert((select quantity=5 and status='hidden' from listings where id='${listing}'),'stock restored once and hidden');`);
});
test('refund receipt cannot be advanced by wrong actor, anonymous caller, skipped stages or withdrawal',()=>{
 tx(`${directGuard}${receiptGuard}${directClaim}${partialAgreement}
 ${rejected(`select report_direct_claim_refund(${id})`)}
 ${rejected(`select confirm_direct_claim_refund(${id})`)}
 ${rejected(`select withdraw_claim(${id})`)}
 ${identity(other)}${rejected(`select report_direct_claim_refund(${id})`)}${rejected(`select confirm_direct_claim_refund(${id})`)}
 reset role;set local role anon;${rejected(`select report_direct_claim_refund(${id})`)}
 ${identity(owner)}select report_direct_claim_refund(${id});
 ${rejected(`select confirm_direct_claim_refund(${id})`)}${rejected(`select report_direct_claim_refund(${id})`)}
 ${identity(buyer)}select confirm_direct_claim_refund(${id});`);
});
test('receipt migration preserves PG partial refund evidence and forbids direct refund RPCs on PG orders',()=>{
 tx(`${approved}${directGuard}${receiptGuard}${identity(owner)}select respond_order(${id},true);select ship_order(${id},'택배','123');
 ${identity(buyer)}select file_claim(${id},'grade','하자 확인',array['https://example.test/photo']);
 ${identity(owner)}select respond_claim(${id},'refund',3000);${rejected(`select report_direct_claim_refund(${id})`)}
 ${identity(buyer)}select answer_refund(${id},true);reset role;
 select test_assert((select status='claimed' and pg_refund_pending from orders where id=${id}),'PG still awaits provider evidence');`);
});
test('direct-only guard rejects safe single orders, atomic orders and PG sessions without reserving stock',()=>{
 tx(`${directGuard}${identity(buyer)}
 ${rejected(`select place_order('${seller}',array['${listing}']::uuid[],'normal','safe','홍길동','01012345678','서울 중구 세종대로 110',null,null)`)}
 ${rejected(`select place_cart_order('${request}','${groups}'::jsonb,'safe')`)}
 ${rejected(`select begin_test_payment('${request}','${groups}'::jsonb)`)}
 reset role;select test_assert((select quantity=5 from listings where id='${listing}'),'safe failures do not reserve stock');
 select test_assert((select count(*)=0 from test_payment_sessions),'no new PG session');
 select test_assert((select count(*)=0 from cart_order_requests),'no new request marker');`);
});
test('direct-only guard permits direct orders and remains closed to authenticated trigger calls',()=>{
 tx(`${directGuard}${create()}reset role;
 select test_assert((select payment_method='direct' and buyer_fee=0 from orders where id=${id}),'direct order without fee');
 select test_assert(not has_function_privilege('authenticated','public.guard_direct_checkout_only()','EXECUTE'),'trigger not callable');`);
});
test('direct-only readiness checks the actual installed function, trigger definitions and permissions',()=>{
 tx(`${directGuard}select test_assert((select prerequisites and function_exists and trigger_count=2 and secure from (${directCheckoutInspectSql}) readiness),'guard ready');
 alter table orders disable trigger direct_checkout_only;
 select test_assert((select not secure from (${directCheckoutInspectSql}) readiness),'disabled guard rejected');`);
});
test('existing approved PG orders retain cancellation and provider-confirmed refund after direct-only cutover',()=>{
 tx(`${approved}${directGuard}${queue('buyer_cancel')}${claim}${finish}reset role;
 select test_assert((select status='cancelled' from orders where id=${id}),'legacy refund preserved');`);
});
test('existing PG sessions recover their original request after direct-only cutover without creating a new session',()=>{
 tx(`${begin}reset role;${directGuard}${identity(buyer)}
 select test_assert(begin_test_payment('${request}','${groups}'::jsonb)=${sid},'same session recovered');`);
});
test('full approved trade preserves pricing and inventory through shipment and creates one contract-blocked settlement',()=>{
 tx(`${begin}
 reset role;select set_config('test.order',(select id::text from orders where test_payment_session_id=${sid}),true);
 select test_assert((select status='payment_pending' and items_total=10000 and shipping_fee=3800 and buyer_fee=414 and total=14214 from orders where id=${id}),'server-priced reservation');
 select test_assert(not exists(select 1 from settlement_queue where order_id=${id}),'no premature settlement');
 ${identity(owner)} ${rejected(`select ship_order(${id},'택배','123')`)}
 ${operation('confirm',"'pg-key'")} ${operation('confirmed')} ${operation('confirmed')}
 ${identity(other)} ${rejected(`select complete_order(${id})`)}
 ${identity(owner)} select respond_order(${id},true);
 ${identity(buyer)} ${rejected(`select complete_order(${id})`)}
 ${identity(owner)} select ship_order(${id},'택배','123');
 ${identity(buyer)} select complete_order(${id}); ${rejected(`select complete_order(${id})`)}
 reset role;
 select test_assert((select status='completed' and total=14214 and pg_refunded=0 from orders where id=${id}),'completed with original financial snapshot');
 select test_assert((select quantity=4 from listings where id='${listing}'),'stock consumed exactly once');
 select test_assert((select count(*)=1 from settlement_queue where order_id=${id} and state='blocked_contract'),'one blocked settlement, no fictional payout');
 ${identity(buyer)} ${rejected(`select * from settlement_queue`)}
 ${identity(owner)} ${rejected(`update settlement_queue set state='held' where order_id=${id}`)}`);
});
test('external balance discrepancy holds a completed trade settlement without changing inventory',()=>{
 tx(`${approved} ${identity(owner)} select respond_order(${id},true);select ship_order(${id},'택배','123');
 ${identity(buyer)} select complete_order(${id});
 reset role;select test_assert(hold_pg_payment(${sid},1000),'provider mismatch accepted for review');
 select test_assert((select state='held' from settlement_queue where order_id=${id}),'settlement held');
 select test_assert((select state='review' from test_payment_sessions where id=${sid}),'payment under review');
 select test_assert((select status='completed' and pg_refunded=0 from orders where id=${id}),'no fabricated refund');
 select test_assert((select quantity=4 from listings where id='${listing}'),'no fabricated restock');`);
});
test('buyer order cancellation queues and serializes refund; state and inventory change only after PG confirmation',()=>{
 tx(`${approved} ${queue('buyer_cancel')}
 select test_assert((select status='paid' and pg_refund_pending from orders where id=${id}),'not prematurely cancelled');
 ${identity(other)} ${rejected(`select request_pg_refund(${id},'buyer_cancel')`)}
 ${identity(owner)} ${rejected(`select ship_order(${id},'택배','123')`)}
 reset role; ${rejected(`select test_payment_operation(${sid},'${buyer}','cancel')`)}
 ${claim} select test_assert((select state='refunding' from test_payment_sessions where id=${sid}),'session serialized');
 ${finish} ${finish}
 select test_assert((select status='cancelled' and pg_refunded=total and not pg_refund_pending from orders where id=${id}),'verified cancelled');
 select test_assert((select quantity=5 from listings where id='${listing}'),'restored once');`);
});
test('seller decline uses refund queue and legacy paid orders retain original transitions',()=>{
 tx(`${approved} ${identity(owner)} select respond_order(${id},false);
 reset role; select set_config('test.refund',(select id::text from payment_refunds where order_id=${id}),true);
 ${claim} ${finish}
 select test_assert((select status='declined' from orders where id=${id}),'verified decline');
 select test_assert((select status='hidden' and quantity=5 from listings where id='${listing}'),'stock hidden');`);
 tx(`${create('safe')} ${identity(owner)} select respond_order(${id},false);
 reset role; select test_assert((select status='declined' from orders where id=${id}),'simulation unchanged');`);
});
test('partial claim acceptance waits for PG and prevents claim withdrawal while refund is queued',()=>{
 tx(`${approved} ${identity(owner)} select respond_order(${id},true);select ship_order(${id},'택배','123');
 ${identity(buyer)} select file_claim(${id},'grade','하자 확인',array['https://example.test/photo']);
 ${identity(owner)} select respond_claim(${id},'refund',3000);
 ${identity(buyer)} select answer_refund(${id},true);
 ${rejected(`select withdraw_claim(${id})`)}
 reset role; select set_config('test.refund',(select id::text from payment_refunds where order_id=${id}),true);
 select test_assert((select status='claimed' and pg_refund_pending from orders where id=${id}),'claim still pending');
 ${claim} ${finish}
 select test_assert((select status='completed' and pg_refunded=3000 from orders where id=${id}),'partial completed');
 select test_assert((select status='resolved' from claims where order_id=${id}),'claim resolved after PG');
 select test_assert((select quantity=4 from listings where id='${listing}'),'no partial restock');
 select test_assert((select state='blocked_contract' from settlement_queue where order_id=${id}),'payout not invented');`);
});
test('returned item is hidden and restocked only after verified full refund',()=>{
 tx(`${approved} ${identity(owner)} select respond_order(${id},true);select ship_order(${id},'택배','123');
 ${identity(buyer)} select file_claim(${id},'damaged','파손',array['https://example.test/photo']);
 ${identity(owner)} select respond_claim(${id},'return',null);
 ${identity(buyer)} select ship_return(${id},'반송 123');
 ${identity(owner)} select confirm_return(${id});
 reset role; select set_config('test.refund',(select id::text from payment_refunds where order_id=${id}),true);
 ${claim} ${finish}
 select test_assert((select status='returned' and pg_refunded=total from orders where id=${id}),'returned');
 select test_assert((select quantity=5 and status='hidden' from listings where id='${listing}'),'returned inventory');`);
});
test('expired PG order queues a refund rather than restoring stock and finance RPCs remain private',()=>{
 tx(`${approved} update orders set accept_by=now()-interval '1 minute' where id=${id};select expire_orders();
 select test_assert((select kind='expiry' and state='queued' from payment_refunds where order_id=${id}),'expiry queued');
 select test_assert((select quantity=4 from listings where id='${listing}'),'still held');
 select test_assert(not has_function_privilege('authenticated','pg_refund_operation(uuid,text,text)','execute'),'no forged evidence');
 select test_assert(not has_function_privilege('authenticated','respond_order_simulation(uuid,boolean)','execute'),'no simulation bypass');`);
});
test('webhook receipt deduplicates completed events and leases pending work; unexplained refunds hold trading',()=>{
 tx(`${approved}
 select test_assert(payment_webhook_receipt(repeat('a',64),${sid})='claimed','first event');
 select test_assert(payment_webhook_receipt(repeat('a',64),${sid})='busy','concurrent event');
 select test_assert(payment_webhook_receipt(repeat('a',64),${sid},true)='done','finished');
 select test_assert(payment_webhook_receipt(repeat('a',64),${sid})='done','duplicate');
 select test_assert(not hold_pg_payment(${sid},999999),'stale greater balance ignored');
 select test_assert(hold_pg_payment(${sid},1000),'unexplained decrease held');
 ${identity(owner)} ${rejected(`select respond_order(${id},true)`)}
 reset role; select test_assert((select state='review' from test_payment_sessions where id=${sid}),'review persisted');`);
});
test('mixed seller cart expiry refunds only expired seller; next refund uses the remaining verified balance',()=>{
 const secondSeller='00000000-0000-0000-0000-000000000020',secondListing='00000000-0000-0000-0000-000000001001';
 const cart=[...JSON.parse(groups),{...JSON.parse(groups)[0],p_seller_id:secondSeller,p_listing_ids:[secondListing]}];
 tx(`insert into sellers(id,user_id) values('${secondSeller}','${other}');
 insert into listings(id,seller_id,price,status,quantity,title) values('${secondListing}','${secondSeller}',6000,'active',2,'두번째 상품');
 ${identity(buyer)} select set_config('test.session',begin_test_payment('${request}','${JSON.stringify(cart)}')::text,true);
 ${operation('confirm',"'pg-key'")} ${operation('confirmed')}
 select set_config('test.order',(select id::text from orders where test_payment_session_id=${sid} and seller_id='${seller}'),true);
 ${identity(owner)} select respond_order(${id},true);
 reset role; update orders set accept_by=now()-interval '1 minute' where test_payment_session_id=${sid} and seller_id='${secondSeller}';
 select expire_orders();select set_config('test.refund',(select id::text from payment_refunds where session_id=${sid}),true);
 ${claim} select pg_refund_operation(${rid},'finish','second-seller-transaction');
 select test_assert((select status='accepted' from orders where id=${id}),'accepted seller preserved');
 select test_assert((select status='expired' from orders where test_payment_session_id=${sid} and seller_id='${secondSeller}'),'only expired seller refunded');
 ${queue('buyer_cancel')} ${claim}
 select test_assert((select balance_before=14214 from payment_refunds where id=${rid}),'remaining balance');
 select pg_refund_operation(${rid},'finish','first-seller-transaction');
 select test_assert((select sum(amount)=(select amount from test_payment_sessions where id=${sid}) from payment_refunds where session_id=${sid} and state='done'),'bounded total refunds');`);
});
test('purchase confirmation preserves another pending PG reservation and its later cancellation restores an active listing',()=>{
 tx(`update listings set quantity=2 where id='${listing}';${approved}
 ${identity(buyer)} select set_config('test.second',begin_test_payment('00000000-0000-0000-0000-000000000201','${groups}')::text,true);
 ${identity(owner)} select respond_order(${id},true);select ship_order(${id},'택배','123');
 ${identity(buyer)} select complete_order(${id});reset role;
 select test_assert((select status='reserved' and quantity=0 from listings where id='${listing}'),'pending stock preserved');
 select test_payment_operation(current_setting('test.second')::uuid,'${buyer}','cancel');
 select test_assert((select status='active' and quantity=1 from listings where id='${listing}'),'pending cancellation restores visibility');`);
});
