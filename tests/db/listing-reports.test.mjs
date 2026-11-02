import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {setTimeout} from 'node:timers/promises';
import {reportingInspectSql} from '../../scripts/reporting-setup.mjs';
const container=`oshi-reports-${process.pid}`;
const admin='00000000-0000-0000-0000-000000000001',user='00000000-0000-0000-0000-000000000002',seller='00000000-0000-0000-0000-000000000003',other='00000000-0000-0000-0000-000000000004';
const listing='00000000-0000-0000-0000-000000001000';
const sql=input=>execFileSync('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
const identity=id=>`reset role; select set_config('request.jwt.claim.sub','${id}',true);set local role authenticated;`;
const tx=input=>sql(`begin;${input} rollback;`);
before(async()=>{
 execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
 sql(readFileSync(new URL('./bootstrap.sql',import.meta.url),'utf8'));
 sql(`alter table sellers add column nickname text default '판매자';
 create table franchises(id text primary key,name text);create table characters(franchise_id text,name text);
 create table products(id text primary key,name text,status text,franchise_id text,character text,type text);
 alter table listings add column seller_id uuid default '00000000-0000-0000-0000-000000000010',add column title text default '신고 테스트 상품',add column product_id text,
 add column franchise_name text,add column character text,add column goods_type text,add column is_set boolean default false,add column set_franchises text[],add column set_characters text[],add column created_at timestamptz default now();
 create table withdrawn(user_id uuid primary key);
 create function withdrawal_access_allowed() returns boolean language sql stable security definer set search_path='' as $$select not exists(select 1 from public.withdrawn where user_id=auth.uid())$$;
 create function check_withdrawal_access() returns void language plpgsql security definer set search_path='' as $$begin if not public.withdrawal_access_allowed() then raise exception 'account withdrawn';end if;end$$;
 create function guard_withdrawn_write() returns trigger language plpgsql security definer set search_path='' as $$begin perform public.check_withdrawal_access();return new;end$$;
 update listings set status='active',quantity=1;grant select on listings to authenticated;`);
 sql(readFileSync(new URL('../../supabase/039_listing_moderation.sql',import.meta.url),'utf8'));
 sql(readFileSync(new URL('../../supabase/053_listing_reports.sql',import.meta.url),'utf8'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});
test('anonymous, invalid input, hidden targets, own listings and withdrawn users are rejected',()=>{
 tx(`set local role anon;select test_rejected('select report_listing(''${listing}'',''fraud'',''사기 의심 내용 확인 요청'')');select test_rejected('select * from listing_reports');
 ${identity(user)} select test_rejected('select report_listing(''${listing}'',null,''사기 의심 내용 확인 요청'')');
 select test_rejected('select report_listing(''${listing}'',''fraud'',''짧음'')');
 select test_rejected('select report_listing(''${listing}'',''other'',repeat(E''\\t'',11))');
 select test_rejected('select report_listing(''${listing}'',''other'',repeat(''가'',2001))');
 select test_rejected('select report_listing(gen_random_uuid(),''other'',''신고 내용 확인 요청합니다'')');
 ${identity(seller)}select test_rejected('select report_listing(''${listing}'',''fraud'',''신고 내용 확인 요청합니다'')');
 reset role;update listings set status='hidden';${identity(user)}select test_rejected('select report_listing(''${listing}'',''fraud'',''신고 내용 확인 요청합니다'')');
 reset role;update listings set status='active';insert into withdrawn values('${user}');${identity(user)}select test_rejected('select report_listing(''${listing}'',''fraud'',''신고 내용 확인 요청합니다'')');`);
});
test('reports are private to reporter/admin; RPC-only writes and pending idempotence',()=>{
 tx(`${identity(user)} select report_listing('${listing}','fraud','사기 의심 내용 확인 요청');select report_listing('${listing}','other','중복 신고 내용 확인 요청');
 select test_assert((select count(*)=1 from listing_reports),'duplicate pending');
 select test_rejected('update listing_reports set status=''dismissed''');select test_rejected('delete from listing_reports');select test_rejected('insert into listing_reports(reporter_id) values(auth.uid())');
 select test_rejected('select review_listing_report((select id from listing_reports limit 1),''dismiss'',''사유'')');
 ${identity(other)}select test_assert((select count(*)=0 from listing_reports),'other private');
 ${identity(seller)}select test_assert((select count(*)=0 from listing_reports),'seller private');
 ${identity(admin)}select test_assert((select count(*)=1 from listing_reports),'admin queue');
 reset role;insert into withdrawn values('${user}');${identity(user)}select test_assert((select count(*)=0 from listing_reports),'withdrawal read guard');`);
});
test('removal is atomic, audited once, preserves orders and notifies without reporter disclosure',()=>{
 tx(`${identity(user)} select report_listing('${listing}','fraud','사기 의심 내용 확인 요청');
 ${identity(other)}select report_listing('${listing}','fraud','다른 사람의 신고 확인 요청');
 ${identity(admin)}select review_listing_report((select id from listing_reports where reporter_id='${user}'),'remove','금지 행위 확인');
 select review_listing_report((select id from listing_reports where reporter_id='${other}'),'remove','이미 삭제된 판매글 확인');
 select test_assert((select count(*)=2 from listing_reports where status='removed' and reviewed_by='${admin}' and reviewed_at is not null),'review audit');
 select test_assert((select count(*)=1 from listing_moderations),'single removal');
 select test_rejected('select review_listing_report((select id from listing_reports limit 1),''dismiss'',''중복 처리'')');
 reset role; select test_assert((select status='hidden' and removed_at is not null from listings),'removed');
 select test_assert((select count(*)=1 from order_items),'orders preserved');
 select test_assert((select count(*)=2 from notifications where title='판매글 신고 처리'),'reporter notifications');
 select test_assert((select body not like '%${user}%' and body not like '%사기 의심 내용%' from notifications where title='판매글 삭제'),'seller gets decision only');`);
});
test('dismissal leaves listing untouched and invalid decisions cannot mutate state',()=>{
 tx(`${identity(user)}select report_listing('${listing}','other','신고 내용 운영 검토 요청');${identity(admin)}
 select test_rejected('select review_listing_report((select id from listing_reports),null,''사유'')');
 select test_rejected('select review_listing_report((select id from listing_reports),''remove'',E'' \\t '')');
 select review_listing_report((select id from listing_reports),'dismiss','위반 근거 부족');
 select test_assert((select status='dismissed' from listing_reports),'closed');
 reset role;select test_assert((select status='active' and removed_at is null from listings),'not removed');
 delete from listings; select test_assert((select listing_id is null and listing_title='신고 테스트 상품' from listing_reports),'deleted target snapshot preserved');`);
});
test('rolling 24 hour limit bounds submissions, with duplicate retries permitted',()=>{
 tx(`insert into listings(id,status,quantity) select gen_random_uuid(),'active',1 from generate_series(1,5);
 ${identity(user)}do $$declare l record;begin for l in select id from public.listings limit 5 loop perform public.report_listing(l.id,'other','신고 내용 확인을 요청합니다');end loop;end$$;
 select report_listing((select listing_id from listing_reports limit 1),'other','신고 내용 재시도를 요청합니다');
 select test_rejected('select report_listing((select id from listings where id not in(select listing_id from listing_reports)),''other'',''추가 접수 한도를 확인합니다'')');
 reset role;update listing_reports set created_at=now()-interval '25 hours';${identity(user)}
 select report_listing((select id from listings where id not in(select listing_id from listing_reports)),'other','하루 지난 접수 한도 확인');`);
});
test('migration readiness verifies actual grants and withdrawal protections',()=>{
 assert.match(sql(reportingInspectSql),/t\|3\|t/);
 tx(`grant insert on listing_reports to authenticated;select test_assert((select not secure from (${reportingInspectSql}) s),'unsafe detected');`);
});
test('concurrent duplicate submissions create one report',async()=>{
 const run=()=>new Promise(resolve=>{
  const child=spawn('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1'],{stdio:['pipe','ignore','ignore']});
  child.stdin.end(`begin;${identity(user)}select report_listing('${listing}','fraud','동시 접수 중복을 확인합니다');commit;`);child.on('close',resolve);
 });
 assert.deepEqual(await Promise.all([run(),run()]),[0,0]);
 assert.equal(sql('select count(*) from listing_reports').trim(),'1');
 sql('delete from listing_reports');
});
