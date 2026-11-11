import {before,after,test} from 'node:test';
import {execFileSync,spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setTimeout} from 'node:timers/promises';
import {withdrawalInspectSql} from '../../scripts/withdrawal-setup.mjs';
import {cartAccessInspectSql} from '../../scripts/cart-order-access-setup.mjs';
const box=`oshi-withdrawal-${process.pid}`;
const actor='00000000-0000-0000-0000-000000000001',buyer='00000000-0000-0000-0000-000000000002',owner='00000000-0000-0000-0000-000000000003',member='00000000-0000-0000-0000-000000000004';
const as=id=>`reset role; select set_config('request.jwt.claim.sub','${id}',true); set local role authenticated;`;
const service=`reset role; select set_config('request.jwt.claim.sub','',true);`;
const rid="current_setting($$test.request$$)::uuid";
const op=action=>`${service} select withdrawal_operation(${rid},'${actor}','${action}');`;
const file=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const sql=q=>execFileSync('docker',['exec','-i',box,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{input:q,encoding:'utf8',stdio:['pipe','pipe','pipe']});
const tx=q=>sql(`begin; ${q} rollback;`);
const request=id=>`${as(id)} select set_config('test.request',request_withdrawal('사유')::text,true);`;
const migration=path=>file(path).replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'');
before(async()=>{
 execFileSync('docker',['run','--rm','-d','--network','none','--name',box,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
 sql(file('./bootstrap.sql'));sql(file('./direct-payment-fixture.sql'));sql(file('../../supabase/021_quantity.sql'));
 sql("alter table orders add constraint orders_status_check check(status in ('paid','accepted','shipped','completed','claimed','returned','cancelled','expired','declined'))");
 sql(file('../../supabase/024_claims.sql'));sql(file('../../supabase/041_order_shipping_validation.sql'));sql(file('../../supabase/043_direct_payment_stages.sql'));
 sql('create role service_role bypassrls; create role authenticator;');
 sql(file('../../supabase/047_test_payment_sessions.sql'));sql(file('../../supabase/048_payment_refunds.sql'));sql(file('../../supabase/040_account_settings.sql'));
 sql(`alter table auth.users add column deleted_at timestamptz; create table auth.sessions(user_id uuid);
 alter table sellers add column nickname text default '회원', add column avatar_url text,add column bio text,add column profile_genres text[] default '{}',add column interests text[] default '{}';
 alter table sellers enable row level security;create policy seller_read on sellers for select using(true);grant select on sellers to anon,authenticated;
 alter table listings add column photos text[] default '{}',add column memo text,add column removed_at timestamptz;
 alter table products add column photo text,add column created_by uuid;
 create table reviews(buyer_id uuid,body text);
 create table wishes(user_id uuid);
 create table seller_verifications(seller_id uuid);
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;
 create policy storage_all on storage.objects for all to authenticated using(true) with check(true);grant all on storage.objects to authenticated;grant usage on schema storage to anon,authenticated;
 update orders set status='completed';`);
 sql(file('../../supabase/051_withdrawal_approval.sql'));
 sql(file('../../supabase/052_withdrawal_media_completion.sql'));
 sql(`select test_assert(prerequisites and object_count=2 and secure and media_guard,'deployment inspection') from (${withdrawalInspectSql}) s;`);
});
after(()=>{try{execFileSync('docker',['rm','-f',box],{stdio:'pipe'});}catch{}});
test('new cart request schema reproduces withdrawal readiness failure and 060 restores the full gate',()=>{
 tx(`${migration('../../supabase/057_atomic_cart_orders.sql')}
 select test_assert((select not secure from (${withdrawalInspectSql}) state),'057 missing restrictive policy is detected');
 select test_assert((select table_exists and policy_count=0 and trigger_count=0 from (${cartAccessInspectSql}) state),'targeted missing guards');
 ${migration('../../supabase/060_cart_order_withdrawal_access.sql')}
 select test_assert((select secure from (${cartAccessInspectSql}) state),'cart guards verified');
 select test_assert((select secure from (${withdrawalInspectSql}) state),'full withdrawal gate restored');
 alter table cart_order_requests disable trigger withdrawal_write_guard;
 select test_assert((select not secure from (${cartAccessInspectSql}) state),'disabled cart write guard rejected');`);
});
test('withdrawn account context cannot insert into cart request history even through a privileged caller',()=>{
 tx(`${migration('../../supabase/057_atomic_cart_orders.sql')}${migration('../../supabase/060_cart_order_withdrawal_access.sql')}
 ${request(member)}${op('begin')}
 select set_config('request.jwt.claim.sub','${member}',true);
 select test_rejected('insert into cart_order_requests(buyer_id,request_id,request_hash) values(''${member}'',gen_random_uuid(),''test'')');
 select test_assert((select count(*)=0 from cart_order_requests),'blocked before history write');`);
});
test('approval is privileged, blocks self-approval and rechecks newly active transactions',()=>{
 tx(`${request(member)} select test_rejected('select withdrawal_operation(${rid},''${actor}'',''begin'')');
 ${service} update orders set buyer_id='${member}',status='paid',direct_payment_status='awaiting_payment';
 select test_rejected('select withdrawal_operation(${rid},''${actor}'',''begin'')');
 select test_assert((select status='pending' from withdrawal_requests where id=${rid}),'still pending');`);
 tx(`${service} insert into admins values('${member}');${request(member)} ${service}
 select test_rejected('select withdrawal_operation(${rid},''${member}'',''begin'')');`);
});
test('new payment reservations and refund review block submission, including terminal orders awaiting refunds',()=>{
 for(const patch of ["status='payment_pending',direct_payment_status='awaiting_payment'","status='completed',pg_refund_pending=true"])
 tx(`${service} update orders set buyer_id='${member}',${patch};${as(member)} select test_assert(withdrawal_blocker()='active_orders','blocked');select test_rejected('select request_withdrawal()');`);
});
test('begin archives contact information, anonymizes public profile, preserves order history and blocks old JWT access',()=>{
 tx(`${request(buyer)} ${op('begin')}
 select test_assert((select recipient_phone='' and recipient_name='탈퇴한 회원' from orders limit 1),'contact removed');
 select test_assert((select records::text like '%01012345678%' from withdrawal_retained_records where request_id=${rid}),'contact archived');
 select test_assert((select count(*)=2 from orders),'orders retained');
 ${as(buyer)} select test_rejected('select check_withdrawal_access()');select test_assert((select count(*)=0 from orders),'old jwt RLS blocked');
 select test_rejected('select request_withdrawal()');
 select test_rejected('insert into storage.objects(bucket_id,name) values(''listing-photos'',''new.jpg'')');
 select test_rejected('select * from withdrawal_retained_records');`);
 tx(`${request(owner)} ${op('begin')}
 select test_assert((select nickname='탈퇴한 회원' and withdrawn_at is not null and avatar_url is null from sellers limit 1),'profile scrubbed');
 select test_assert((select status='hidden' and removed_at is not null and photos='{}' from listings limit 1),'listings hidden');
 select test_assert((select count(*)=0 from seller_bank),'bank removed');
 select test_assert((select bool_and(direct_bank is null) from orders),'bank snapshot scrubbed');
 ${service} select test_rejected('insert into orders(id,buyer_id,seller_id,status) values(gen_random_uuid(),''${member}'',''00000000-0000-0000-0000-000000000010'',''paid'')');`);
});
test('approval resumes idempotently and cannot complete before media, auth deletion and session revocation',()=>{
 tx(`${request(member)} ${op('begin')} ${op('begin')}
 select test_assert((select count(*)=1 from withdrawal_retained_records),'one retained record');
 select test_rejected('select withdrawal_operation(${rid},''${actor}'',''finish'')');${op('files_done')}
 select test_rejected('select withdrawal_operation(${rid},''${actor}'',''finish'')');
 update auth.users set deleted_at=now() where id='${member}';insert into auth.sessions values('${member}');
 select test_rejected('select withdrawal_operation(${rid},''${actor}'',''finish'')');delete from auth.sessions;
 ${op('finish')} ${op('begin')} ${op('finish')}
 select test_assert((select status='completed' and reason='' from withdrawal_requests where id=${rid}),'completed exactly once');
 ${as(actor)} select test_assert(jsonb_array_length(admin_withdrawals())=1,'completed visible');`);
});
test('cancelled requests cannot be approved and archive files stay private',()=>{
 tx(`${request(member)} select cancel_withdrawal(${rid});${service}
 select test_rejected('select withdrawal_operation(${rid},''${actor}'',''begin'')');
 ${as(member)} select test_rejected('insert into storage.objects(bucket_id,name) values(''withdrawal-retained'',''file.jpg'')');`);
});

test('a pending PG session blocks approval even without an active order',()=>{
 tx(`${request(member)} ${service}
 insert into test_payment_sessions(buyer_id,request_id,request_body,amount,state) values('${member}',gen_random_uuid(),'{}',1000,'review');
 select test_assert(withdrawal_target_blocker('${member}')='pending_payment','payment review blocks');
 select test_rejected('select withdrawal_operation(${rid},''${actor}'',''begin'')');`);
});
async function holdAccountRequest(body){
 const child=spawn('docker',['exec','-i',box,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{stdio:['pipe','pipe','pipe']});
 let output='',errors='';child.stderr.on('data',chunk=>{errors+=chunk;});
 const exited=new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error(errors)));});
 const ready=new Promise((resolve,reject)=>{child.stdout.on('data',chunk=>{output+=chunk;if(output.includes('withdrawal-lock-ready'))resolve();});child.on('exit',()=>{if(!output.includes('withdrawal-lock-ready'))reject(Error(errors));});});
 child.stdin.end(`begin;${as(member)} select check_withdrawal_access();select 'withdrawal-lock-ready';select pg_sleep(0.8);${body} commit;`);
 await ready;return {exited};
}
test('approval waits for in-flight account access and a concurrent cancellation wins before approval',async()=>{
 const requestId=sql(`begin;${request(member)}commit;`).trim().split('\n').filter(line=>/^[0-9a-f-]{36}$/.test(line)).at(-1);
 try {
  let held=await holdAccountRequest('');let start=Date.now();
  tx(`${service} select withdrawal_operation('${requestId}','${actor}','begin');`);
  assert.ok(Date.now()-start>400);await held.exited;
  held=await holdAccountRequest(`select cancel_withdrawal('${requestId}');`);
  assert.throws(()=>tx(`${service} select withdrawal_operation('${requestId}','${actor}','begin');`));await held.exited;
  assert.equal(sql(`select status from withdrawal_requests where id='${requestId}'`).trim(),'cancelled');
 }finally{sql(`delete from withdrawal_requests where id='${requestId}'`);}
});

test('media checkpoint rejects remaining public uploads and missing private evidence before identity deletion',()=>{
 tx(`${request(member)} ${op('begin')}
 insert into storage.objects(bucket_id,name) values('listing-photos','${member}/proof.jpg');
 select test_rejected('select withdrawal_operation(${rid},''${actor}'',''files_done'')');
 delete from storage.objects where bucket_id='listing-photos';
 update withdrawal_retained_records set photo_urls=array['https://bagxwxvpzxepsdsrdvoi.supabase.co/storage/v1/object/public/listing-photos/${member}/proof.jpg'] where request_id=${rid};
 select test_rejected('select withdrawal_operation(${rid},''${actor}'',''files_done'')');
 insert into storage.objects(bucket_id,name) values('withdrawal-retained',${rid}::text||'/proof.jpg');
 ${op('files_done')} select test_assert((select files_done from withdrawal_requests where id=${rid}),'private copy and empty public prefix verified');`);
});
