import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { recentTradesInspectSql, recentTradesMigrationSql, recentTradesPending } from '../../scripts/recent-trades-setup.mjs';
import { setTimeout } from 'node:timers/promises';
const container = `oshi-trades-${process.pid}`;
const sql = input => execFileSync('docker', ['exec', '-i', container, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At'], {input, encoding:'utf8', stdio:['pipe','pipe','pipe']});
const tx = input => sql(`begin; ${input} rollback;`);
const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const oid = n => `00000000-0000-0000-0000-${String(n).padStart(12,'0')}`;
const order = (n, extra = '') => `insert into orders(id,status,completed_at,items_total,discount,is_test) values('${oid(n)}','completed','2026-10-${n}T23:30:00Z',10000,1000,false); insert into order_items(order_id,listing_id,price) values('${oid(n)}','00000000-0000-0000-0000-000000001000',${n * 1000}); ${extra}`;
before(async () => {
 execFileSync('docker', ['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'], {stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(error){if(n===59)throw error;await setTimeout(250);}}
 sql(file('./bootstrap.sql'));
 sql(`create function auth.role() returns text language sql as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;
 create table products(id text primary key,status text); insert into products values('p','approved'),('q','approved'),('pending','pending');
 alter table listings add column product_id text default 'p', add column is_set boolean default false;
 alter table orders add column items_total integer default 10000, add column discount integer default 0, add column test_payment_session_id uuid;
 alter table order_items add column price integer default 10000;
 create table claims(order_id uuid,status text);
 alter table claims enable row level security;
 alter table order_items enable row level security;
 grant usage on schema public to anon,authenticated;`);
 const state = () => JSON.parse(sql(`select row_to_json(s) from (${recentTradesInspectSql}) s`));
 assert.equal(recentTradesPending(state()),true);
 sql(recentTradesMigrationSql());
 assert.equal(recentTradesPending(state()),false);
});
after(() => {try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});
const trusted = `select set_config('request.jwt.claim.role','service_role',true);`;
test('existing and new orders default to test; buyers cannot opt into live history', () => {
 tx(`select test_assert((select is_test from orders limit 1),'legacy test');
 insert into orders(id,status) values('${oid(1)}','completed');
 select test_assert((select is_test from orders where id='${oid(1)}'),'default test');
 select test_rejected($q$update orders set is_test=false$q$);
 select test_rejected($q$insert into orders(id,status,is_test) values('${oid(2)}','completed',false)$q$);
 select test_assert((select count(*)=0 from product_recent_trades(array['p'])),'tests excluded');`);
});
test('latest completion wins over minimum price; discounts are proportional and output is public without order data', () => {
 tx(`${trusted}${order(10)}${order(11)} set local role anon;
 select test_assert((select price=9900 and completed_at='2026-10-11T23:30:00Z' from product_recent_trades(array['p'])),'latest discounted item');
 select test_assert((select array_agg(key order by key)=array['completed_at','price','product_id'] from jsonb_object_keys((select to_jsonb(t) from product_recent_trades(array['p']) t)) key),'public fields only');
 select test_rejected('select * from orders');select test_rejected('select * from order_items');`);
});
test('test sessions, test orders, incomplete orders, returns and partial refunds never replace valid history', () => {
 tx(`${trusted}${order(10)}${order(11,`update orders set is_test=true where id='${oid(11)}';`)}
 ${order(12,`update orders set test_payment_session_id='${oid(99)}' where id='${oid(12)}';`)}
 ${order(13,`update orders set status='shipped' where id='${oid(13)}';`)}
 ${order(14,`insert into claims values('${oid(14)}','resolved');`)}
 select test_assert((select price=9000 from product_recent_trades(array['p'])),'excluded newer records');`);
});
test('withdrawn claims remain eligible; pending products, sets and unlinked items do not create history', () => {
 tx(`${trusted}${order(10,`insert into claims values('${oid(10)}','withdrawn');`)}
 update listings set product_id='pending';${order(11)}
 update listings set product_id='q',is_set=true;${order(12)}
 update listings set is_set=false,product_id=null;${order(13)}
 select test_assert((select count(*)=1 from product_recent_trades(array['p','q','pending'])),'only valid snapshot');`);
});
test('reclassification, repricing and removal cannot move or alter historical item prices', () => {
 tx(`${trusted}${order(10)} update listings set product_id='q',status='hidden';
 select test_assert((select price=9000 from product_recent_trades(array['p'])),'original product price');
 select test_assert((select count(*)=0 from product_recent_trades(array['q'])),'no moved trade');
 select test_rejected($q$update order_items set product_id_at_order='q' where order_id='${oid(10)}'$q$);
 select test_rejected($q$update order_items set price=1 where order_id='${oid(10)}'$q$);
 update products set status='pending' where id='p';
 select test_assert((select count(*)=0 from product_recent_trades(array['p'])),'private product');`);
});
test('bounded lookups support empty input and deterministic completion ties', () => {
 tx(`${trusted}${order(10)}${order(11,`update orders set completed_at='2026-10-10T23:30:00Z' where id='${oid(11)}';`)}
 select test_assert((select price=9900 from product_recent_trades(array['p','p'])),'tie uses order ID');
 select test_assert((select count(*)=0 from product_recent_trades('{}')),'empty');
 select test_rejected($q$select * from product_recent_trades(array_fill('p'::text,array[501]))$q$);`);
 assert.equal(sql(`select prosecdef and proconfig @> array['search_path=""'] from pg_proc where proname='product_recent_trades'`).trim(),'t');
});
