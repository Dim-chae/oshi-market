alter table sellers add column store_chains text[] default array['gs','cu','seven'],
  add column ship_fees jsonb default '{"normal":3800,"half":2000}',
  add column bundle_min_count int, add column bundle_rate numeric, add column free_shipping_over int;
alter table orders drop constraint orders_status_check;
alter table orders alter column id set default gen_random_uuid(), alter column status set default 'paid';
-- Supabase의 테이블 기본 권한이 있어도 SELECT 전용 RLS로 직접 변경을 막는다.
grant select,insert,update,delete on orders to authenticated;
alter table orders add column recipient_name text, add column recipient_phone text, add column recipient_address text,
  add column ship_method text, add column pickup_chain text, add column pickup_store text, add column payment_method text,
  add column items_total int, add column discount int, add column shipping_fee int, add column buyer_fee int,
  add column ship_change_fee int, add column accepted_at timestamptz, add column shipped_at timestamptz,
  add column tracking_company text, add column tracking_number text,
  add column accept_by timestamptz default now()+interval '24 hours';
alter table listings drop column quantity;
create table products(id text primary key,name text);
alter table listings add column seller_id uuid default '00000000-0000-0000-0000-000000000010',
  add column price int default 10000,add column ship_fees jsonb default '{}',
  add column ship_methods text[] default array['normal','half'], add column product_id text,
  add column title text default '테스트 상품';
alter table order_items add column price int;
create table seller_bank(seller_id uuid primary key, bank text, account text, holder text);
alter table seller_bank enable row level security;
create policy "own bank" on seller_bank for all to authenticated
  using(seller_id=public.my_seller_id()) with check(seller_id=public.my_seller_id());
grant select,insert,update,delete on seller_bank to authenticated;
insert into seller_bank values('00000000-0000-0000-0000-000000000010','테스트 은행','123456789','테스트 판매자');
update orders set payment_method='direct',status='accepted',recipient_name='기존 주문',recipient_phone='01012345678',
  recipient_address='서울 중구 세종대로 110',ship_method='normal',shipping_fee=3800,items_total=10000,discount=0,buyer_fee=0;
insert into orders(id,buyer_id,seller_id,total,status,payment_method,ship_method)
  values('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000010',10000,'shipped','direct','normal');
update listings set status='active';
