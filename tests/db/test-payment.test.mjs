import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const container = `oshi-pg-payment-${process.pid}`;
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
  sql(file('../../supabase/025_claim_note_dedupe.sql'));
  sql('create trigger orders_notify after update on orders for each row execute function notify_order();');
  sql(file('../../supabase/041_order_shipping_validation.sql'));
  sql(file('../../supabase/043_direct_payment_stages.sql'));
  sql("create role service_role bypassrls; alter table orders add constraint orders_status_check check(status in ('paid','accepted','shipped','completed','claimed','returned','cancelled','expired','declined'));");
  sql(file('../../supabase/047_test_payment_sessions.sql'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});

const request='00000000-0000-0000-0000-000000000200';
const groups=JSON.stringify([{p_seller_id:seller,p_listing_ids:[listing],p_ship_method:'normal',p_name:'홍길동',p_phone:'01012345678',p_address:'서울 중구 세종대로 110',p_pickup_chain:null,p_pickup_store:null}]);
const begin=`${identity(buyer)} select set_config('test.session',begin_test_payment('${request}','${groups}')::text,true);`;
const sid="current_setting('test.session')::uuid";
const operation=(a,key='null')=>`reset role; select test_payment_operation(${sid},'${buyer}','${a}',${key});`;
test('begin reserves and prices server-side once; changed retry rejected; pending cannot be accepted',()=>{
 tx(`${begin} select begin_test_payment('${request}','${groups}');
 ${rejected(`select begin_test_payment('${request}','[]')`)}
 reset role; select test_assert((select amount=14214 from test_payment_sessions where id=${sid}),'server total');
 select test_assert((select quantity=4 from listings where id='${listing}'),'once only');
 select test_assert((select count(*)=1 from orders where test_payment_session_id=${sid} and status='payment_pending'),'pending');
 ${identity(owner)} select test_assert((select count(*)=0 from orders where test_payment_session_id=${sid}),'seller cannot see pending');
 ${rejected(`select respond_order((select id from orders where test_payment_session_id=${sid}),true)`)}
 ${identity(buyer)} ${rejected(`select test_payment_operation(${sid},'${buyer}','confirmed')`)}
 ${rejected('select * from test_payment_sessions')}`);
});
test('verified confirmation is idempotent, key immutable, ownership checked; refund restores stock exactly once',()=>{
 tx(`${begin} ${operation('confirm',"'pg-key'")} ${operation('confirmed')} ${operation('confirmed')}
 select test_assert((select count(*)=1 from orders where test_payment_session_id=${sid} and status='paid'),'approved order');
 ${rejected(`select test_payment_operation(${sid},'${other}','read')`)}
 ${rejected(`select test_payment_operation(${sid},'${buyer}','confirm','different')`)}
 ${operation('cancel')} select test_assert((select quantity=4 from listings where id='${listing}'),'reserved during refund');
 ${operation('cancelled')} ${operation('read')}
 select test_assert((select quantity=5 from listings where id='${listing}'),'one restoration');
 ${rejected(`select test_payment_operation(${sid},'${buyer}','confirmed')`)}`);
});
test('unapproved browser close expires safely; unknown approval never expires or releases inventory',()=>{
 tx(`${begin} reset role; update test_payment_sessions set expires_at=now()-interval '1 minute';select expire_orders();
 select test_assert((select state='cancelled' from test_payment_sessions where id=${sid}),'expired ready');
 select test_assert((select quantity=5 from listings where id='${listing}'),'restored');`);
 tx(`${begin} ${operation('confirm',"'pg-key'")} update test_payment_sessions set expires_at=now()-interval '1 day';select expire_orders();
 select test_assert((select state='confirming' from test_payment_sessions where id=${sid}),'unknown preserved');
 ${rejected(`select test_payment_operation(${sid},'${buyer}','cancel')`)}
 select test_assert((select quantity=4 from listings where id='${listing}'),'still reserved');`);
});
test('ordinary order functions cannot bypass confirmed PG cancellation or change paid totals',()=>{
 tx(`${begin} ${operation('confirm',"'pg-key'")} ${operation('confirmed')}
 ${rejected(`update orders set status='declined' where test_payment_session_id=${sid}`)}
 ${rejected(`update orders set total=1 where test_payment_session_id=${sid}`)}
 update orders set status='accepted' where test_payment_session_id=${sid};
 update orders set status='shipped' where test_payment_session_id=${sid};
 ${rejected(`select test_payment_operation(${sid},'${buyer}','cancel')`)}`);
});
test('expired confirmed orders queue refund without releasing stock; legacy expiry remains available',()=>{
 tx(`${begin} ${operation('confirm',"'pg-key'")} ${operation('confirmed')}
 update orders set accept_by=now()-interval '1 minute' where test_payment_session_id=${sid};select expire_orders();
 select test_assert((select state='cancelling' from test_payment_sessions where id=${sid}),'refund queued');
 select test_assert((select quantity=4 from listings where id='${listing}'),'stock retained');
 ${identity(owner)} ${rejected(`select respond_order((select id from orders where test_payment_session_id=${sid}),true)`)}
 reset role; ${operation('cancelled')}
 select test_assert((select quantity=5 from listings where id='${listing}'),'released after verified refund');`);
});
test('scheduler service role can expire and reconcile but public roles cannot',()=>{
 tx(`select test_assert(has_function_privilege('service_role','expire_orders()','execute'),'scheduler expiry grant');
 select test_assert(has_function_privilege('service_role','test_payment_operation(uuid,uuid,text,text)','execute'),'service operation grant');
 select test_assert(not has_function_privilege('authenticated','test_payment_operation(uuid,uuid,text,text)','execute'),'no browser evidence writes');
 select test_assert(not has_function_privilege('anon','begin_test_payment(uuid,jsonb)','execute'),'no anonymous reservations');`);
});
