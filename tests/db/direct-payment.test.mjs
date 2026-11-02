import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const container = `oshi-direct-payment-${process.pid}`;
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
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});

test('migration preserves legacy shipments without inventing confirmation and gates old accepted orders',()=>{
  tx(`select test_assert((select direct_payment_status='legacy_unverified' and direct_payment_confirmed_at is null from orders where id='00000000-0000-0000-0000-000000000101'),'legacy shipment');
    select test_assert((select direct_payment_status='awaiting_payment' and direct_payment_due_at>now() from orders where id='00000000-0000-0000-0000-000000000100'),'legacy acceptance');
    ${identity(owner)} ${rejected("select ship_order('00000000-0000-0000-0000-000000000100','택배','123')")}`);
});
test('only buyer can report and only seller can confirm, with no shipment before confirmation',()=>{
  tx(`${create()}
    ${rejected(`select report_direct_payment(${id})`)}
    ${accept} select test_assert((select direct_payment_status='awaiting_payment' from orders where id=${id}),'awaiting after acceptance');
    ${rejected(`select ship_order(${id},'택배','123')`)}
    ${rejected(`select report_direct_payment(${id})`)}
    ${rejected(`select confirm_direct_payment(${id})`)}
    ${identity(other)} ${rejected(`select report_direct_payment(${id})`)} ${rejected(`select confirm_direct_payment(${id})`)}
    ${report} ${rejected(`select report_direct_payment(${id})`)} ${rejected(`select confirm_direct_payment(${id})`)}
    ${confirm} ${rejected(`select confirm_direct_payment(${id})`)}
    select ship_order(${id},'택배','123');
    select test_assert((select status='shipped' and direct_payment_reported_at is not null and direct_payment_confirmed_at is not null from orders where id=${id}),'shipped after confirmed');
    reset role; select test_assert((select count(*)=1 from notifications where order_id=${id} and title='입금 알림 (테스트)'),'one seller notification');
    select test_assert((select count(*)=1 from notifications where order_id=${id} and title='입금 확인 (테스트)'),'one buyer notification');`);
});
test('account is private before acceptance and frozen against later seller account edits',()=>{
  tx(`${create()} select test_assert((select count(*)=0 from order_bank(${id})),'not disclosed yet');
    ${accept} update seller_bank set account='987654321';
    ${identity(other)} select test_assert((select count(*)=0 from order_bank(${id})),'unrelated account denied');
    ${identity(buyer)} select test_assert((select account='123456789' from order_bank(${id})),'frozen account');
    update orders set direct_payment_status='confirmed' where id=${id};
    update orders set direct_bank='{}' where id=${id};
    select test_assert((select direct_payment_status='awaiting_payment' and direct_bank->>'account'='123456789' from orders where id=${id}),'RLS prevented forged confirmation and account');
    ${rejected(`insert into orders(id,buyer_id,seller_id) values(gen_random_uuid(),'${buyer}','${seller}')`)}
    ${report} ${confirm} ${identity(buyer)} select test_assert((select count(*)=0 from order_bank(${id})),'no repeat payment prompt');
    set local role anon; ${rejected(`select report_direct_payment(${id})`)} ${rejected(`select confirm_direct_payment(${id})`)}
    ${rejected(`select restore_order_stock(array[${id}])`)}`);
});
test('buyer or seller can cancel before a report exactly once; reported payments cannot be cancelled or auto-expired',()=>{
  tx(`${create()} ${accept} ${identity(buyer)} select cancel_direct_order(${id});
    ${rejected(`select cancel_direct_order(${id})`)} reset role;
    select test_assert((select quantity=5 from listings where id='${listing}'),'restocked exactly once');`);
  tx(`${create()} ${accept} select cancel_direct_order(${id}); reset role;
    select test_assert((select count(*)=1 from notifications where order_id=${id} and user_id='${buyer}' and title='판매자 취소'),'buyer notified');`);
  tx(`${create()} ${accept} ${report}
    ${rejected(`select cancel_direct_order(${id})`)} ${identity(owner)} ${rejected(`select cancel_direct_order(${id})`)}
    reset role; update orders set direct_payment_due_at=now()-interval '1 day' where id=${id};
    select expire_orders(); select test_assert((select status='accepted' and direct_payment_status='payment_reported' from orders where id=${id}),'reported preserved');
    select test_assert((select quantity=4 from listings where id='${listing}'),'still reserved');`);
});
test('unreported timeout releases multiple quantities of the same listing and refuses late reports',()=>{
  tx(`${create()} ${accept} ${create()} ${accept}
    reset role; update orders set direct_payment_due_at=now()-interval '1 day' where id<> '00000000-0000-0000-0000-000000000100' and status='accepted';
    ${identity(buyer)} ${rejected(`select report_direct_payment(${id})`)} reset role;
    select test_assert(expire_orders()=2,'two orders expire');
    select test_assert((select quantity=5 from listings where id='${listing}'),'both quantities restored');
    select test_assert(expire_orders()=0,'expiry idempotent');`);
});
test('safe payments keep their acceptance/shipping path and cannot use direct payment RPCs',()=>{
  tx(`${create('safe')} ${accept}
    select test_assert((select direct_payment_status is null from orders where id=${id}),'safe state separate');
    ${rejected(`select confirm_direct_payment(${id})`)}
    select ship_order(${id},'택배','123');
    ${identity(buyer)} ${rejected(`select report_direct_payment(${id})`)}
    select complete_order(${id});
    select test_assert((select status='completed' from orders where id=${id}),'safe complete');`);
});
test('declines require a valid seller response and expired acceptance restores stock once',()=>{
  tx(`${create()} ${identity(other)} ${rejected(`select respond_order(${id},false)`)}
    ${identity(owner)} ${rejected(`select respond_order(${id},null)`)}
    select respond_order(${id},false); ${rejected(`select respond_order(${id},false)`)} reset role;
    select test_assert((select quantity=5 and status='hidden' from listings where id='${listing}'),'declined stock preserved and hidden');`);
  tx(`${create()} reset role; update orders set accept_by=now()-interval '1 minute' where id=${id};
    ${identity(owner)} ${rejected(`select respond_order(${id},true)`)} reset role;
    select expire_orders(); select test_assert((select quantity=5 from listings where id='${listing}'),'expired acceptance restored');`);
});
test('shipping change acceptance still requires payment confirmation for direct orders',()=>{
  tx(`${create('direct','half')} reset role; update orders set ship_change_fee=1800 where id=${id};
    ${identity(owner)} ${rejected(`select respond_order(${id},true)`)}
    ${identity(buyer)} select answer_ship_change(${id},true,'서울 중구 세종대로 110');
    ${identity(owner)} ${rejected(`select ship_order(${id},'택배','123')`)}
    ${report} ${confirm} select ship_order(${id},'택배','123');
    select test_assert((select ship_method='normal' and total=13800 from orders where id=${id}),'final amount');`);
});
test('concurrent report and cancellation have one winner and preserve inventory',async()=>{
  const output=sql(`begin; ${create()} ${accept} select ${id}; commit;`);
  const oid=output.match(/[0-9a-f]{8}-[0-9a-f-]{27}/g).at(-1);
  const run=(fn)=>new Promise(resolve=>{
    const child=spawn('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1'],{stdio:['pipe','ignore','ignore']});
    child.stdin.end(`begin; ${identity(buyer)} select ${fn}('${oid}'); commit;`);
    child.on('close',resolve);
  });
  const codes=await Promise.all([run('report_direct_payment'),run('cancel_direct_order')]);
  assert.equal(codes.filter(n=>n===0).length,1);
  sql(`select test_assert((select (status='cancelled' and (select quantity=5 from listings)) or
    (status='accepted' and direct_payment_status='payment_reported' and (select quantity=4 from listings)) from orders where id='${oid}'),'single race winner');`);
});
