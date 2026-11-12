import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const container = `oshi-trader-suspensions-${process.pid}`;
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
  sql('create role service_role bypassrls;');
  sql(file('../../supabase/061_beta_phone_verification.sql'));
  sql(file('../../supabase/062_beta_depositor_name.sql'));
  sql(`create function public.check_withdrawal_access() returns void language sql as $$ select $$;
  create function public.withdrawal_access_allowed() returns boolean language sql as $$ select true $$;
  insert into sellers(id,user_id) values ('00000000-0000-0000-0000-000000000020','${buyer}'),('00000000-0000-0000-0000-000000000030','${other}');
  insert into phone_verifications values('${buyer}',repeat('a',64),now(),false),('${owner}',repeat('b',64),now(),false),('${other}',repeat('c',64),now(),false);`);
  sql(file('../../supabase/063_trader_report_suspensions.sql'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});



const admin = '00000000-0000-0000-0000-000000000001';
const reportTrader = `${identity(buyer)} select set_config('test.report',report_trader('${seller}','fraud','입금 후 연락이 끊긴 거래입니다',null)::text,true);`;
const rid = "current_setting('test.report')::uuid";
test('one report blocks account, current bank reuse and new orders/listings while hiding report details',()=>{
 tx(`${reportTrader}
 select test_assert(seller_trade_suspended('${seller}'),'frozen');
 ${rejected(`select place_order('${seller}',array['${listing}']::uuid[],'normal','direct','홍길동','01012345678','서울 중구 세종대로 110',null,null)`)}
 select test_assert(report_trader('${seller}','fraud','중복 제출도 같은 접수 번호 사용',null)=${rid},'idempotent');
 select test_assert((select count(*)=0 from trader_reports),'not public report');
 ${rejected(`select review_trader_report(${rid},'release','위조 해제')`)}
 ${identity(owner)} ${rejected(`insert into listings(id,seller_id) values(gen_random_uuid(),'${seller}')`)}
 ${rejected(`update seller_bank set account='new' where seller_id='${seller}'`)}
 ${identity(other)} ${rejected(`insert into seller_bank values('00000000-0000-0000-0000-000000000030','다른 은행','123-456-789','타인')`)}
 ${identity(admin)} select test_assert((select count(*)=1 from trader_reports),'admin sees reports');
 select review_trader_report(${rid},'maintain','자료 추가 확인');
 select test_assert(seller_trade_suspended('${seller}'),'maintained');
 select review_trader_report(${rid},'release','확인 후 해제');
 select test_assert(not seller_trade_suspended('${seller}'),'released');
 select test_assert((select count(*)=2 from trader_report_reviews),'review history');`);
});
test('existing order stays actionable and target must be the other party',()=>{
 tx(`${create()} ${accept}
 ${identity(other)} ${rejected(`select report_trader('${seller}','fraud','주문과 관계없는 타인의 신고내용',${id})`)}
 ${identity(buyer)} select set_config('test.report',report_trader('${seller}','fraud','입금 후 거래 내용 확인 요청합니다',${id})::text,true);
 select test_assert(order_trade_suspended(${id}),'order notice');
 select report_direct_payment(${id},'홍길동');
 ${identity(owner)} select confirm_direct_payment(${id}); select ship_order(${id},'택배','123');
 ${identity(buyer)} select complete_order(${id});
 select test_assert((select status='completed' from orders where id=${id}),'existing order can complete');
 ${identity(other)} ${rejected(`select order_trade_suspended(${id})`)}
 ${identity(owner)} ${rejected(`select report_trader('${seller}','fraud','자신의 계정을 신고하는 시도입니다',null)`)}
 select report_trader('00000000-0000-0000-0000-000000000020','other','구매자의 거래 행동에 관한 신고입니다',${id});`);
});
test('all active reports must be released and past order bank is frozen even after bank edit',()=>{
 tx(`${create()} ${accept}
 ${identity(owner)} update seller_bank set account='987654321' where seller_id='${seller}';
 ${identity(buyer)} select set_config('test.report',report_trader('${seller}','fraud','처음 안내한 계좌와 변경 계좌 확인',${id})::text,true);
 ${identity(other)} select report_trader('${seller}','fraud','동일 판매자에 대한 별도의 신고',null);
 ${identity(admin)} select review_trader_report(${rid},'release','첫 신고 해제');
 select test_assert(seller_trade_suspended('${seller}'),'other report remains');
 reset role; select test_assert((select array_length(bank_hashes,1)=2 from trader_reports where id=${rid}),'snapshot and current bank captured');
 ${identity(admin)} select review_trader_report((select id from trader_reports where reporter_id='${other}'),'release','다른 신고도 해제');
 select test_assert(not seller_trade_suspended('${seller}'),'all released');`);
});
test('a new order waiting behind a report observes the committed suspension', async()=>{
 let ready;
 const barrier=new Promise(resolve=>{ready=resolve;});
 function run(input,onData=()=>{}) {
  return new Promise(resolve=>{
   const child=spawn('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{stdio:['pipe','pipe','pipe']});
   child.stdout.on('data',data=>onData(data.toString()));
   child.stderr.resume();child.stdin.end(input);child.on('close',resolve);
  });
 }
 const reporting=run(`begin; ${reportTrader} select 'report-barrier'; select pg_sleep(0.5); commit;`,text=>{if(text.includes('report-barrier'))ready();});
 await barrier;
 const order=run(`begin; ${create()} commit;`);
 assert.equal(await reporting,0);
 assert.notEqual(await order,0);
 sql(`select test_assert((select quantity=5 from listings where id='${listing}'),'blocked order did not reserve stock');`);
});
