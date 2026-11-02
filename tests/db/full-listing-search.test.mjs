import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {setTimeout} from 'node:timers/promises';
import {inspectSql,searchMigrationSql} from '../../scripts/listing-search-setup.mjs';
const container=`oshi-search-${process.pid}`;
const sql=input=>execFileSync('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const rows=(query,order='newest',limit=120,role='anon')=>JSON.parse(sql(`begin;set local role ${role};select search_listing_feed($q$${query}$q$,'${order}',${limit});rollback;`).split('\n').find(line=>line.startsWith('[')));
before(async()=>{
 execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
 sql(`create role anon;create role authenticated;
 create table products(id text primary key,name text,status text);
 create table listings(id uuid primary key default gen_random_uuid(),product_id text references products,title text,character text,franchise_name text,price integer,created_at timestamptz,status text,quantity integer,removed_at timestamptz);
 alter table products enable row level security;create policy product_read on products for select using(status='approved');
 alter table listings enable row level security;create policy listing_read on listings for select using(franchise_name<>'비공개');
 grant select on listings,products to anon,authenticated;
 create function search_catalog(text) returns jsonb language sql as $$select '[]'::jsonb$$;
 insert into products values('public-product','정식 우사기 인형','approved'),('private-product','비공개 상품명','pending');
 insert into listings(title,franchise_name,price,created_at,status,quantity)
 select '최신 비대상 '||n,'테스트',10000,now()+n*interval '1 minute','active',1 from generate_series(1,350) n;
 insert into listings(id,title,character,franchise_name,price,created_at,status,quantity) values
 ('00000000-0000-0000-0000-000000000001','오래된 우사기 인형','우사기','치이카와',500,'2020-01-01','active',1),
 ('00000000-0000-0000-0000-000000000002','오래된 우사기 인형','우사기','치이카와',2000,'2026-01-01','active',1);
 insert into listings(title,franchise_name,price,created_at,status,quantity)
 select '동일 검색어','테스트',10000,now()+n*interval '1 minute','active',1 from generate_series(1,150) n;
 insert into listings(id,title,franchise_name,price,created_at,status,quantity) values
 ('00000000-0000-0000-0000-000000000003','동일 검색어','테스트',1,'2000-01-01','active',1),
 ('00000000-0000-0000-0000-000000000004','동일 검색어','테스트',90000,'2000-01-01','active',1);`);
 const inspect=()=>JSON.parse(sql(`select row_to_json(s) from (${inspectSql}) s`));
 assert.deepEqual(inspect(),{prerequisites:true,object_count:0,secure:false});sql(searchMigrationSql());
 assert.deepEqual(inspect(),{prerequisites:true,object_count:1,secure:true});assert.throws(()=>sql(searchMigrationSql()));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});
test('older matches remain discoverable past 350 unrelated recent listings with order-independent tokens',()=>{
 for(const role of ['anon','authenticated']){
  const result=rows('인형 치이카와 오래된 우사기','newest',120,role);assert.equal(result.length,2);
  assert.equal(result[0].price,2000);assert.equal(result[1].price,500);
 }
});
test('global price sorting occurs before the result limit in both directions',()=>{
 const cheap=rows('동일 검색어','price-asc'),expensive=rows('동일 검색어','price-desc');
 assert.equal(cheap.length,120);assert.equal(cheap[0].price,1);assert.equal(expensive[0].price,90000);
 assert.equal(rows('동일 검색어','newest',10000).length,120);assert.equal(rows('동일 검색어','newest',0).length,1);
});
test('literal wildcard and quoted tokens cannot broaden results or execute SQL',()=>{
 sql(`insert into listings(title,franchise_name,price,created_at,status,quantity) values('100% _ O''Reilly','테스트',100,now(),'active',1)`);
 assert.equal(rows('%').length,1);assert.equal(rows('_').length,1);assert.equal(rows("O'Reilly").length,1);
 assert.equal(rows("x'; delete from listings; --").length,0);assert.ok(Number(sql('select count(*) from listings'))>500);
 assert.deepEqual(rows(''),[]);assert.deepEqual(rows(' '.repeat(3)),[]);assert.deepEqual(rows('x'.repeat(201)),[]);
});
test('unavailable listings and RLS-hidden records do not appear, and pending product names are not disclosed',()=>{
 sql(`insert into listings(title,franchise_name,price,created_at,status,quantity,removed_at) values
 ('가려진매물','테스트',1,now(),'sold',1,null),('가려진매물','테스트',1,now(),'reserved',1,null),
 ('가려진매물','테스트',1,now(),'active',0,null),('가려진매물','테스트',1,now(),'active',1,now()),
 ('가려진매물','비공개',1,now(),'active',1,null);
 insert into listings(product_id,title,franchise_name,price,created_at,status,quantity) values('private-product','공개 판매글','테스트',10,now(),'active',1),('public-product',null,'치이카와',10,now(),'active',1);`);
 assert.deepEqual(rows('가려진매물'),[]);assert.deepEqual(rows('비공개 상품명'),[]);
 const publicListing=rows('공개 판매글');assert.equal(publicListing.length,1);assert.equal(publicListing[0].products,null);
 assert.equal(rows('정식 인형')[0].products.name,'정식 우사기 인형');
});
test('ties use creation time then ID; unsupported sort values use newest order',()=>{
 sql(`insert into listings(id,title,franchise_name,price,created_at,status,quantity) values
 ('00000000-0000-0000-0000-000000000011','동률검사','테스트',1,'2026-01-01','active',1),
 ('00000000-0000-0000-0000-000000000012','동률검사','테스트',1,'2026-01-01','active',1),
 ('00000000-0000-0000-0000-000000000013','동률검사','테스트',1,'2025-01-01','active',1);`);
 for(const order of ['newest','unknown','price-asc','price-desc'])assert.deepEqual(rows('동률검사',order).map(r=>r.id.slice(-2)),['11','12','13']);
});
