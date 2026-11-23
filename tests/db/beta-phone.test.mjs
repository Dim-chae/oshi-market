import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const container = `oshi-beta-phone-${process.pid}`;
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
  sql(`create table withdrawn_test(id uuid primary key);
  create function public.withdrawal_access_allowed() returns boolean language sql stable as $$ select not exists(select 1 from withdrawn_test where id=auth.uid()) $$;`);
  sql(file('../../supabase/064_phone_withdrawal_access.sql'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});


const hash = 'a'.repeat(64), code = 'b'.repeat(64);
test('OTP attempts persist, codes expire, and one phone cannot verify two accounts',()=>{
 tx(`select test_assert(begin_phone_challenge('${buyer}','${hash}','${code}',false),'send');
 select test_assert(not begin_phone_challenge('${buyer}','${hash}','${code}',false),'cooldown');
 select test_assert(not finish_phone_challenge('${buyer}','wrong'),'wrong');
 select test_assert((select attempts=1 from phone_challenges where user_id='${buyer}'),'attempt persists');
 select test_assert(finish_phone_challenge('${buyer}','${code}'),'verify');
 select test_assert(not finish_phone_challenge('${buyer}','${code}'),'no replay');
 update phone_send_limits set window_at=now()-interval '2 hours',last_sent=now()-interval '2 hours';
 select begin_phone_challenge('${other}','${hash}','${code}',false);
 select test_assert(not finish_phone_challenge('${other}','${code}'),'duplicate');
 ${identity(buyer)} select test_assert(my_phone_verified(),'own status');
 ${rejected("select * from phone_verifications")}
 ${rejected("select begin_phone_challenge('"+buyer+"','"+hash+"','"+code+"',false)")}`);
});
test('five wrong guesses lock even a correct code; expired codes fail',()=>{
 tx(`select begin_phone_challenge('${buyer}','${hash}','${code}',false);
 select finish_phone_challenge('${buyer}','wrong') from generate_series(1,5);
 select test_assert(not finish_phone_challenge('${buyer}','${code}'),'locked');
 update phone_challenges set attempts=0,expires_at=now()-interval '1 second';
 select test_assert(not finish_phone_challenge('${buyer}','${code}'),'expired');`);
});
test('test OTP never grants production trades, and direct writes cannot bypass phone gates',()=>{
 tx(`${identity(buyer)} ${rejected(`select place_order('${seller}',array['${listing}']::uuid[],'normal','direct','홍길동','01012345678','서울 중구 세종대로 110',null,null)`)}
 reset role; select begin_phone_challenge('${buyer}','${hash}','${code}',true);
 select finish_phone_challenge('${buyer}','${code}');
 ${identity(buyer)} select test_assert(not my_phone_verified(),'test cannot grant');
 reset role; ${rejected(`insert into listings(id,seller_id) values(gen_random_uuid(),'${seller}')`)}
 ${rejected(`update seller_bank set account='1' where seller_id='${seller}'`)}`);
});

test('named report belongs to buyer and shipment still requires seller confirmation',()=>{
 tx(`insert into phone_verifications values('${buyer}','${hash}',now(),false);
 ${create()} ${accept}
 ${identity(buyer)} ${rejected(`select report_direct_payment(${id},' ')`)}
 ${rejected(`select report_direct_payment(${id})`)}
 select report_direct_payment(${id},'홍길동');
 ${rejected(`select confirm_direct_payment(${id})`)}
 ${identity(owner)} ${rejected(`select ship_order(${id},'택배','123')`)}
 select confirm_direct_payment(${id}); select ship_order(${id},'택배','123');
 select test_assert((select depositor_name='홍길동' and status='shipped' from orders where id=${id}),'named shipment');`);
});

test('different names require a known reason and do not block confirmation',()=>{
 for(const reason of ['family','proxy','name_format','other']) tx(`insert into phone_verifications values('${buyer}','${hash}',now(),false);
 ${create()} ${accept} ${identity(buyer)}
 ${rejected(`select report_direct_payment(${id},'다른 이름')`)}
 ${rejected(`select report_direct_payment(${id},'다른 이름','invalid')`)}
 ${rejected(`select report_direct_payment(${id},'다른 이름','other')`)}
 ${rejected(`select report_direct_payment(${id},'다른 이름','other',' ')`)}
 ${identity(other)} ${rejected(`select report_direct_payment(${id},'다른 이름','${reason}')`)}
 ${identity(buyer)} select report_direct_payment(${id},'다른 이름','${reason}',${reason==='other'?"'직접 입력 사유'":'null'});
 ${rejected(`select confirm_direct_payment(${id})`)}
 ${identity(owner)} select confirm_direct_payment(${id});
 select test_assert((select depositor_name='다른 이름' and depositor_reason='${reason}' and direct_payment_status='confirmed' from orders where id=${id}),'different name accepted');`);
 tx(`insert into phone_verifications values('${buyer}','${hash}',now(),false);
 ${create()} ${accept} ${identity(buyer)} select report_direct_payment(${id},'홍길동','family');
 select test_assert((select depositor_reason is null from orders where id=${id}),'matching names clear reason');`);
});

test('phone tables carry the restrictive withdrawal policy required by the deploy check',()=>{
 tx(`select test_assert((select count(*)=3 from pg_policy where polname='withdrawal_access' and not polpermissive
  and polrelid in ('public.phone_verifications'::regclass,'public.phone_challenges'::regclass,'public.phone_send_limits'::regclass)),'policies');
 select test_assert(not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'phone_%'
  and c.relrowsecurity and not exists(select 1 from pg_policy p where p.polrelid=c.oid and p.polname='withdrawal_access' and not p.polpermissive)),'no gaps');`);
});
