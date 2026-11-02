import { after, before, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const container = `oshi-shipping-test-${process.pid}`;
const buyer = '00000000-0000-0000-0000-000000000002';
const seller = '00000000-0000-0000-0000-000000000010';
const listing = '00000000-0000-0000-0000-000000001000';
function sql(input) { return execFileSync('docker', ['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'], { input, encoding:'utf8', stdio:['pipe','pipe','pipe'] }); }
const tx = (input) => sql(`begin; select set_config('request.jwt.claim.sub','${buyer}',true); set local role authenticated; ${input} rollback;`);
const order = (name = '홍길동', phone = '010-1234-5678', address = '서울 중구 세종대로 110', method = 'normal', chain = null, store = null) =>
  `select place_order('${seller}',array['${listing}']::uuid[],'${method}','safe',${quote(name)},${quote(phone)},${quote(address)},${quote(chain)},${quote(store)})`;
const quote = (v) => v === null ? 'null' : `'${v.replaceAll("'", "''")}'`;
const reject = (statement) => `select test_rejected(${quote(statement)});`;
before(async () => {
  execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
  for (let n=0;n<60;n++) { try { sql('select 1'); break; } catch(e) { if(n===59)throw e; await setTimeout(250); } }
  sql(readFileSync(new URL('./bootstrap.sql',import.meta.url),'utf8'));
  sql(`alter table sellers add column store_chains text[] default array['gs','cu','seven'], add column ship_fees jsonb default '{"normal":3800,"half":2000}', add column bundle_min_count int, add column bundle_rate numeric, add column free_shipping_over int;
    alter table orders drop constraint orders_status_check;
    alter table orders alter column id set default gen_random_uuid(), alter column status set default 'paid';
    alter table orders add column recipient_name text, add column recipient_phone text, add column recipient_address text,
      add column ship_method text, add column pickup_chain text, add column pickup_store text, add column payment_method text,
      add column items_total int, add column discount int, add column shipping_fee int, add column buyer_fee int,
      add column ship_change_fee int, add column accepted_at timestamptz;
    alter table listings drop column quantity;
    create table products(id text primary key,name text);
    alter table listings add column seller_id uuid default '${seller}',add column price int default 10000,add column ship_fees jsonb default '{}',add column ship_methods text[] default array['normal','half'], add column product_id text, add column title text default '테스트 상품';
    alter table order_items add column price int;
    update listings set status='active';`);
  sql(readFileSync(new URL('../../supabase/021_quantity.sql',import.meta.url),'utf8'));
  sql(readFileSync(new URL('../../supabase/041_order_shipping_validation.sql',import.meta.url),'utf8'));
});
after(() => { try { execFileSync('docker',['rm','-f',container],{stdio:'pipe'}); } catch {} });

test('RPC bypass rejects invalid delivery details without creating orders or reserving stock', () => {
  const cases = [order('', '01012345678'), order('123'), order('가'.repeat(51)), order('홍길동','123'), order('홍길동',null), order('홍길동','01012345678','아무데나'), order('홍길동','01012345678',null), order('홍길동','01012345678','서울 중구\n세종대로 110')];
  tx(cases.map(reject).join('\n')+`reset role; select test_assert((select count(*)=1 from orders),'no orders created'); select test_assert((select quantity=1 and status='active' from listings),'stock untouched');`);
});
test('valid international recipient and phone normalize; inventory and order item are created', () => {
  tx(`${order(' Anne-Marie O’Neil ')}; reset role;
    select test_assert((select count(*)=1 from orders where recipient_name='Anne-Marie O’Neil' and recipient_phone='01012345678'),'normalized');
    select test_assert((select quantity=0 and status='reserved' from listings),'reserved');
    select test_assert((select count(*)=2 from order_items),'item created');`);
});
test('half shipping requires a valid chain and bounded store, while allowing no home address', () => {
  tx(`${reject(order('홍길동','01012345678','','half',null,'테스트점'))}
    ${reject(order('홍길동','01012345678','','half','gs','1'))}
    ${order('홍길동','02-123-4567','','half','gs','테스트점')}; reset role;
    select test_assert((select count(*)=1 from orders where ship_method='half' and recipient_address='' and pickup_store='테스트점'),'valid pickup');`);
});
test('shipping change acceptance validates address and rejected change preserves state', () => {
  tx(`${order('홍길동','01012345678','','half','cu','테스트점')}; reset role;
    update orders set ship_change_fee=1800 where ship_method='half'; set local role authenticated;
    ${reject("select answer_ship_change((select id from orders where ship_method='half'),true,'대충')")}
    select test_assert((select status='paid' from orders where ship_method='half'),'not accepted');
    select answer_ship_change((select id from orders where ship_method='half'),true,'서울 중구 세종대로 110');
    select test_assert((select count(*)=1 from orders where status='accepted' and ship_method='normal' and pickup_store is null),'changed');`);
});
test('legacy invalid orders retain lifecycle access and cannot receive new invalid shipping details', () => {
  tx(`reset role; update orders set status='shipped';
    select test_assert((select status='shipped' from orders),'old order progressed');
    ${reject("update orders set recipient_phone='123'")}
    select test_assert(not has_function_privilege('authenticated','validate_order_shipping()','execute'),'no direct function grant');`);
});
