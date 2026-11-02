import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectSql,catalogMigrationSql} from '../../scripts/catalog-setup.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {setTimeout} from 'node:timers/promises';
const container=`oshi-catalog-${process.pid}`;
const admin='00000000-0000-0000-0000-000000000001';
const owner='00000000-0000-0000-0000-000000000003';
const first='00000000-0000-0000-0000-000000001000',second='00000000-0000-0000-0000-000000001001';
const identity=id=>`reset role;select set_config('request.jwt.claim.sub','${id}',true);set local role authenticated;`;
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const sql=input=>execFileSync('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
const tx=input=>sql(`begin;${input} rollback;`);
const save=(id='null',code='JAN-1',confirmed='true')=>`select save_catalog_product(${id},'새 카탈로그','test','캐릭터','plush','https://images.test/catalog.jpg','시리즈','${code}','原名','S','https://source.test/product',${confirmed});`;
const selection=`(select jsonb_agg(jsonb_build_object('id',l.id,'version',md5(to_jsonb(l)::text))) from listings l where id in('${first}','${second}'))`;
const link=`select link_catalog_listings('approved',${selection},'동일 상품 확인');`;
before(async()=>{
 execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(error){if(n===59)throw error;await setTimeout(250);}}
 sql(file('./bootstrap.sql'));
 sql(`alter table sellers add column nickname text default '판매자';
 create table franchises(id text primary key,name text);insert into franchises values('test','테스트 장르');
 create table characters(franchise_id text,name text);insert into characters values('test','캐릭터');
 create table products(id text primary key default gen_random_uuid()::text,franchise_id text,name text,type text,character text,photo text,series text,aliases text[] not null default '{}',status text,created_by uuid);
 alter table products enable row level security;
 create policy product_read on products for select using(status='approved' or public.is_admin());
 create policy product_request on products for insert to authenticated with check(created_by=auth.uid() and status='pending' and photo is not null);
 grant select on products to authenticated; grant insert on products to authenticated;
 create unique index product_name on products(franchise_id,name);
 insert into products(id,franchise_id,name,type,character,photo,status) values('approved','test','정식 상품','plush','캐릭터','https://images.test/catalog.jpg','approved'),('pending','test','검토 상품','plush','캐릭터','https://images.test/catalog.jpg','pending');
 alter table listings add column seller_id uuid default '00000000-0000-0000-0000-000000000010',add column title text default '정식 상품 별명',add column product_id text references products,add column franchise_name text default '테스트 장르',add column character text default '캐릭터',add column goods_type text default 'plush',add column is_set boolean default false,add column set_franchises text[] default '{}',add column set_characters text[] default '{}',add column photos text[] default array['seller-photo'],add column price integer default 10000,add column created_at timestamptz default now();
 update listings set status='active',quantity=2;
 insert into listings(id,quantity,status) values('${second}',1,'active');
 grant select on listings,products,franchises to anon,authenticated;`);
 sql(file('../../supabase/039_listing_moderation.sql'));
 const state=()=>JSON.parse(sql(`select row_to_json(s) from (${inspectSql}) s`));
 assert.deepEqual(state(),{prerequisites:true,object_count:0,secure:false});
 sql(catalogMigrationSql());
 assert.deepEqual(state(),{prerequisites:true,object_count:11,secure:true});
 assert.throws(()=>sql(catalogMigrationSql()));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});
test('catalog metadata and candidate queue are admin-only; ordinary product requests cannot forge source metadata',()=>{
 tx(`${identity(owner)} select test_rejected($q$${save()}$q$); select test_rejected('select catalog_candidates()');select test_rejected($q$${link}$q$);
 select test_rejected($q$insert into products(franchise_id,name,type,status,created_by,photo,catalog_code) values('test','위조','plush','pending','${owner}','photo','forged')$q$);
 reset role;set local role anon;select test_rejected('select catalog_candidates()');`);
});
test('catalog create requires image confirmation, unique identifiers and https sources while preserving review status',()=>{
 tx(`${identity(admin)} select test_rejected($q$${save('null','JAN-1','false')}$q$);${save()}
 select test_assert((select status='pending' and catalog_code='JAN-1' and variant='S' from products where name='새 카탈로그'),'pending identified catalog');
 select test_rejected($q$select save_catalog_product(null,'다른 이름','test','','plush','https://images.test/a.jpg','','jan-1','','','',true)$q$);
 select test_rejected($q$select save_catalog_product(null,'잘못된 출처','test','','plush','https://images.test/a.jpg','','','','','javascript:alert(1)',true)$q$);`);
});
test('batch linking is atomic, audited, notifies each seller and preserves listing prices/photos and order history',()=>{
 tx(`${identity(admin)} select test_assert(jsonb_array_length(catalog_candidates())=2,'candidates');${link}
 select test_assert(jsonb_array_length(catalog_candidates())=0,'linked removed from queue');
 select test_assert((select count(*)=2 from listings where product_id='approved' and price=10000 and photos=array['seller-photo']),'listing data preserved');
 select test_assert((select count(*)=2 from listing_moderations where reason='동일 상품 확인'),'audit');
 reset role;select test_assert((select count(*)=1 from order_items where listing_id='${first}'),'order history');
 select test_assert((select count(*)=2 from notifications where title='판매글 분류 변경'),'seller notified');`);
});
test('stale selection, duplicate IDs, mismatched classification and unavailable target roll back the entire batch',()=>{
 tx(`${identity(admin)} select set_config('test.selection',${selection}::text,true);
 reset role;update listings set price=9000 where id='${second}';
 ${identity(admin)} select test_rejected($q$select link_catalog_listings('approved',current_setting('test.selection')::jsonb,'확인')$q$);
 select test_assert((select count(*)=0 from listings where product_id is not null),'no partial links');
 select test_rejected($q$select link_catalog_listings('pending',${selection},'확인')$q$);
 select test_rejected($q$select link_catalog_listings('approved',jsonb_build_array(jsonb_build_object('id','${first}'),jsonb_build_object('id','${first}')),'확인')$q$);
 reset role;update listings set goods_type='figure' where id='${second}';
 ${identity(admin)} select test_rejected($q$${link}$q$);select test_assert((select count(*)=0 from listings where product_id is not null),'mismatch atomic');`);
});
test('linked classification cannot drift through a product edit and removed/set/reserved listings stay out of the queue',()=>{
 tx(`${identity(admin)} ${link}
 select test_rejected($q$select save_catalog_product('approved','새 이름','test','다른 캐릭터','plush','https://images.test/catalog.jpg')$q$);
 ${save("'approved'")}
 select test_assert((select '정식 상품'=any(aliases) and status='approved' from products where id='approved'),'old name searchable');`);
 tx(`update listings set is_set=true where id='${first}';update listings set status='reserved' where id='${second}';${identity(admin)}select test_assert(jsonb_array_length(catalog_candidates())=0,'exclude unavailable');`);
});
test('public catalog search matches code, original names and aliases without exposing pending or unprepared products',()=>{
 tx(`${identity(admin)} ${save("'approved'")} ${link}
 reset role;select set_config('request.jwt.claim.sub','',true);set local role anon;
 select test_assert(jsonb_array_length(search_catalog('JAN-1 原名'))=1,'code and original name');
 select test_assert((search_catalog('정식 상품')->0->>'listing_count')::integer=2,'old name alias and count');
 select test_assert((search_catalog('JAN-1')->0->>'min_price')::integer=10000,'asking price');
 select test_assert(jsonb_array_length(search_catalog('검토 상품'))=0,'pending excluded');
 select test_assert(jsonb_array_length(search_catalog('%'))=0,'wildcards literal');
 select test_assert(jsonb_array_length(search_catalog(''))=0,'empty query bounded');
 reset role;update products set photo=null where id='approved';set local role anon;
 select test_assert(jsonb_array_length(search_catalog('JAN-1'))=0,'missing representative excluded');`);
});
