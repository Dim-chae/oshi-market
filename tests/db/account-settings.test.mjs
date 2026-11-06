import { after, before, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { notificationOptionsInspectSql, notificationOptionsMigrationSql, notificationOptionsPending } from '../../scripts/notification-options-setup.mjs';
import assert from 'node:assert/strict';
const container = `oshi-account-test-${process.pid}`;
const admin = '00000000-0000-0000-0000-000000000001';
const owner = '00000000-0000-0000-0000-000000000003';
const other = '00000000-0000-0000-0000-000000000002';
const listing = '00000000-0000-0000-0000-000000001000';
const seller = '00000000-0000-0000-0000-000000000010';
const identity = (id) => `reset role; select set_config('request.jwt.claim.sub','${id}',true); set local role authenticated;`;
function sql(input) { return execFileSync('docker', ['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'], { input, encoding:'utf8', stdio:['pipe','pipe','pipe'] }); }
const tx = (input) => sql(`begin; ${input} rollback;`);
before(async()=>{
 execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
 sql(readFileSync(new URL('./bootstrap.sql',import.meta.url),'utf8'));
 sql("alter table sellers add column nickname text default '테스트 회원'");
 sql(readFileSync(new URL('../../supabase/040_account_settings.sql',import.meta.url),'utf8'));
 const inspect=()=>JSON.parse(sql(`select row_to_json(state) from (${notificationOptionsInspectSql}) state`));
 assert.equal(notificationOptionsPending(inspect()),true);
 sql(notificationOptionsMigrationSql());
 assert.equal(notificationOptionsPending(inspect()),false);
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});
const member='00000000-0000-0000-0000-000000000004';
test('notification settings are private and only their owner can insert or update',()=>{
 tx(`${identity(member)} insert into notification_preferences(user_id,wish_alerts,unread_badge) values('${member}',false,false);
  ${identity(other)} select test_assert((select count(*)=0 from notification_preferences),'settings private');
  select test_rejected('insert into notification_preferences(user_id) values(''${owner}'')');
  ${identity(member)} update notification_preferences set unread_badge=true;
  select test_assert((select not wish_alerts and unread_badge from notification_preferences),'owner settings');
  select test_rejected('delete from notification_preferences');`);
});
test('optional wish alerts stop at insertion while transactional and moderation notices remain',()=>{
 tx(`insert into notification_preferences(user_id,wish_alerts) values('${member}',false);
  insert into notifications(user_id,title) values('${member}','위시 매물 등록'),('${member}','새 주문'),('${member}','판매글 삭제'),('${other}','위시 매물 등록');
  select test_assert((select count(*)=0 from notifications where user_id='${member}' and title='위시 매물 등록'),'optional suppressed');
  select test_assert((select count(*)=2 from notifications where user_id='${member}'),'mandatory retained');
  select test_assert((select count(*)=1 from notifications where user_id='${other}'),'default enabled');`);
});
test('anonymous calls and direct withdrawal mutation are forbidden',()=>{
 tx(`set local role anon; select test_rejected('select withdrawal_blocker()'); select test_rejected('select request_withdrawal()'); select test_rejected('select admin_withdrawals()');
  ${identity(member)} select test_rejected('insert into withdrawal_requests(user_id) values(''${member}'')'); select test_rejected('select admin_withdrawals()');`);
});
test('active buyer or seller orders and the last admin block submission at the database',()=>{
 tx(`${identity(other)} select test_assert(withdrawal_blocker()='active_orders','buyer blocked'); select test_rejected('select request_withdrawal()');
  ${identity(owner)} select test_assert(withdrawal_blocker()='active_orders','seller blocked'); select test_rejected('select request_withdrawal()');
  ${identity(admin)} select test_assert(withdrawal_blocker()='last_admin','last admin blocked'); select test_rejected('select request_withdrawal()');`);
});
test('valid request is idempotent, private, notifies admins once and retains the live account',()=>{
 tx(`${identity(member)} select test_assert(withdrawal_blocker() is null,'eligible'); select request_withdrawal('  테스트 사유  '); select request_withdrawal('다시 요청');
  select test_assert((select count(*)=1 from withdrawal_requests where reason='테스트 사유'),'one request');
  ${identity(other)} select test_assert((select count(*)=0 from withdrawal_requests),'other cannot read');
  ${identity(admin)} select test_assert(jsonb_array_length(admin_withdrawals())=1,'admin queue');
  reset role; select test_assert((select count(*)=1 from notifications where title='회원 탈퇴 신청'),'one admin notice');
  select test_assert(exists(select 1 from auth.users where id='${member}'),'request does not delete auth user');`);
});
test('only requester can cancel and cancelled history permits another request',()=>{
 tx(`${identity(member)} select request_withdrawal();
  ${identity(other)} select test_rejected('select cancel_withdrawal((select id from withdrawal_requests limit 1))');
  ${identity(member)} select cancel_withdrawal((select id from withdrawal_requests limit 1)); select request_withdrawal();
  select test_assert((select count(*)=2 from withdrawal_requests),'history retained');
  select test_assert((select count(*)=1 from withdrawal_requests where status='pending'),'new pending');
  select test_rejected('update withdrawal_requests set reason=''changed''');`);
});
test('invalid rationale and eligibility changes are rechecked during submission',()=>{
 tx(`${identity(member)} select test_rejected('select request_withdrawal(repeat(''가'',1001))');
  reset role; update orders set buyer_id='${member}';
  ${identity(member)} select test_rejected('select request_withdrawal()');
  select test_assert((select count(*)=0 from withdrawal_requests),'no invalid request');`);
});

test('each optional category is independent and transactional notices remain',()=>{
 for(const [column,titles] of [
  ['review_alerts',['새 후기']],
  ['product_request_alerts',['상품 등록 완료','상품 등록 요청 반려']],
  ['genre_request_alerts',['장르 등록 완료','장르 등록 요청 거절']],
 ]) tx(`insert into notification_preferences(user_id,${column}) values('${member}',false);
  insert into notifications(user_id,title) values ${['위시 매물 등록','새 후기','상품 등록 완료','상품 등록 요청 반려','장르 등록 완료','장르 등록 요청 거절','새 주문','발송 시작','클레임 접수','판매글 삭제'].map(title=>`('${member}','${title}')`).join(',')};
  select test_assert((select count(*)=${10-titles.length} from notifications),'only chosen category suppressed');
  select test_assert(not exists(select 1 from notifications where title in (${titles.map(t=>`'${t}'`).join(',')})),'category suppressed');`);
});
