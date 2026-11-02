import { after, before, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
const container = `oshi-moderation-test-${process.pid}`;
const admin = '00000000-0000-0000-0000-000000000001';
const owner = '00000000-0000-0000-0000-000000000003';
const other = '00000000-0000-0000-0000-000000000002';
const listing = '00000000-0000-0000-0000-000000001000';
const seller = '00000000-0000-0000-0000-000000000010';
const identity = (id) => `reset role; select set_config('request.jwt.claim.sub','${id}',true); set local role authenticated;`;
function sql(input) { return execFileSync('docker', ['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'], { input, encoding:'utf8', stdio:['pipe','pipe','pipe'] }); }
const tx = (input) => sql(`begin; ${input} rollback;`);
before(async () => {
  execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
  for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
  sql(readFileSync(new URL('./bootstrap.sql',import.meta.url),'utf8'));
  sql(`alter table sellers add column nickname text default '테스트 판매자';
    create table franchises(id text primary key,name text not null);
    create table characters(franchise_id text references franchises,name text);
    create table products(id text primary key,franchise_id text references franchises,name text,status text,type text,character text);
    alter table listings add column seller_id uuid references sellers default '${seller}', add column product_id text references products,
      add column title text default '테스트 판매글', add column franchise_name text default '테스트 장르', add column character text,
      add column goods_type text default 'plush', add column is_set boolean default false,
      add column set_franchises text[] default '{}', add column set_characters text[] default '{}', add column created_at timestamptz default now();
    alter table listings enable row level security;
    create policy "public read" on listings for select using(true);
    create policy "own listing insert" on listings for insert to authenticated with check(seller_id=public.my_seller_id());
    create policy "own listing update" on listings for update to authenticated using(seller_id=public.my_seller_id());
    create policy "own listing delete" on listings for delete to authenticated using(seller_id=public.my_seller_id());
    grant select on listings to anon; grant select,insert,update,delete on listings to authenticated;
    insert into franchises values('test','테스트 장르'),('second','다른 장르');
    insert into characters values('test','테스트 캐릭터'),('second','다른 캐릭터');
    insert into products values('approved','second','테스트 상품','approved','figure','다른 캐릭터'),('pending','test','검토 상품','pending','plush',null);
    update listings set status='active',quantity=2;`);
  sql(readFileSync(new URL('../../supabase/039_listing_moderation.sql',import.meta.url),'utf8'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});

test('only admins can list and moderate; direct removal metadata forgery is blocked',()=>{
  tx(`set local role anon; select test_rejected('select admin_listings()'); select test_rejected('select moderate_listing(''${listing}'',''remove'',''사유'')');
    ${identity(other)} select test_rejected('select admin_listings()'); select test_rejected('select moderate_listing(''${listing}'',''remove'',''사유'')');
    ${identity(owner)} select test_rejected('update listings set removed_at=now()');
    select test_rejected('insert into listings(id,seller_id,removed_at) values(gen_random_uuid(),''${seller}'',now())');
    ${identity(admin)} select test_assert(jsonb_array_length(admin_listings())=1,'admin queue');`);
});
test('removal hides public reads, preserves orders, sends reason once, and retains immutable audit',()=>{
  tx(`${identity(admin)} select moderate_listing('${listing}','remove','금지 품목');
    select test_assert(jsonb_array_length(admin_listings('',true))=1,'removed queue');
    select test_assert((select count(*)=1 from listing_moderations where actor_id='${admin}' and reason='금지 품목' and before_data->>'status'='active' and after_data->>'status'='hidden'),'audit');
    select test_rejected('select moderate_listing(''${listing}'',''remove'',''중복'')');
    select test_rejected('delete from listing_moderations');
    reset role; select test_assert((select count(*)=1 from order_items where listing_id='${listing}'),'order preserved');
    select test_assert((select count(*)=1 from notifications where user_id='${owner}' and title='판매글 삭제' and body like '%금지 품목%'),'one reason notification');
    select set_config('request.jwt.claim.sub','',true); set local role anon; select test_assert((select count(*)=0 from listings),'public invisible');
    ${identity(other)} select test_assert((select count(*)=0 from listings),'other invisible');
    select test_assert((select count(*)=0 from listing_moderations),'audit private');`);
});
test('seller and lifecycle updates cannot republish removed listings or erase moderation',()=>{
  tx(`${identity(admin)} select moderate_listing('${listing}','remove','사유');
    ${identity(owner)} update listings set status='active';
    select test_assert((select status='hidden' from listings),'seller cannot republish');
    select test_rejected('update listings set removed_at=null'); select test_rejected('delete from listings');
    reset role; update listings set status='active',quantity=quantity+1;
    select test_assert((select status='hidden' and removed_at is not null and quantity=3 from listings),'lifecycle restock remains hidden');`);
});
test('classification derives approved product fields and preserves price-independent order history',()=>{
  tx(`${identity(admin)} select moderate_listing('${listing}','classify','상품 연결','approved','잘못된 이름','다른 값','plush');
    select test_assert((select product_id='approved' and franchise_name='다른 장르' and character='다른 캐릭터' and goods_type='figure' and quantity=2 and status='active' from listings),'canonical derived');
    select test_assert((select count(*)=1 from listing_moderations where action='classify'),'audit written');
    reset role; select test_assert((select title='테스트 상품' from order_items),'order snapshot retained');
    select test_assert((select count(*)=1 from notifications where title='판매글 분류 변경' and body like '%상품 연결%'),'reason notification');`);
});
test('unlinking a catalog listing retains a title and validates genre, character, type and reason',()=>{
  tx(`update listings set product_id='approved',title=null; ${identity(admin)}
    select test_rejected('select moderate_listing(''${listing}'',''classify'',''사유'',''pending'')');
    select test_rejected('select moderate_listing(''${listing}'',''classify'',''사유'',null,''없는 장르'',null,''plush'')');
    select test_rejected('select moderate_listing(''${listing}'',''classify'',''사유'',null,''테스트 장르'',''다른 캐릭터'',''plush'')');
    select test_rejected('select moderate_listing(''${listing}'',''classify'',''사유'',null,''테스트 장르'',null,''invalid'')');
    select test_rejected('select moderate_listing(''${listing}'',''remove'','' '')');
    select moderate_listing('${listing}','classify','자유 매물 분류',null,'테스트 장르','테스트 캐릭터','plush');
    select test_assert((select title='테스트 상품' and product_id is null and character='테스트 캐릭터' from listings),'fallback title');`);
});
test('set classification validates all genres and characters without changing set mode',()=>{
  tx(`update listings set is_set=true; ${identity(admin)}
    select test_rejected('select moderate_listing(''${listing}'',''classify'',''사유'',null,null,null,''etc'')');
    select test_rejected('select moderate_listing(''${listing}'',''classify'',''사유'',null,null,null,''etc'',array[''테스트 장르''],array[''다른 캐릭터''])');
    select moderate_listing('${listing}','classify','세트 분류',null,null,null,'etc',array['테스트 장르','다른 장르'],array['다른 캐릭터']);
    select test_assert((select is_set and product_id is null and cardinality(set_franchises)=2 and set_characters=array['다른 캐릭터'] from listings),'set tags retained');`);
});
test('verification is publicly readable but sellers and admins cannot self-issue or mutate it',()=>{
  tx(`insert into seller_verifications(seller_id) values('${seller}'); set local role anon;
    select test_assert((select count(*)=1 from seller_verifications),'public badge');
    ${identity(owner)} select test_rejected('insert into seller_verifications values(''${seller}'',now())');
    select test_rejected('delete from seller_verifications');
    ${identity(admin)} select test_rejected('update seller_verifications set created_at=now()');`);
});
