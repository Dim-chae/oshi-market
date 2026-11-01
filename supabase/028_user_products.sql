-- 1) 종류 늘림: 문구(stationery) · 생활용품(living) · 가방·파우치(bag) · 의류(apparel)
-- 2) 사용자가 상품(카탈로그)을 직접 등록. 위시는 상품 단위, 상품마다 "N명이 찾는 중"

alter table products drop constraint products_type_check;
alter table products add constraint products_type_check
  check (type in ('plush', 'mascot', 'figure', 'acrylic', 'badge', 'stationery', 'living', 'bag', 'apparel', 'etc'));
alter table listings drop constraint listings_goods_type_check;
alter table listings add constraint listings_goods_type_check
  check (goods_type in ('plush', 'mascot', 'figure', 'acrylic', 'badge', 'stationery', 'living', 'bag', 'apparel', 'etc'));

alter table products alter column id set default gen_random_uuid()::text;
alter table products add column photo text;
alter table products add column created_by uuid references auth.users (id);
alter table products add column created_at timestamptz not null default now();
-- 같은 장르에 같은 이름 중복 등록 막기 (공백·대소문자 무시)
create unique index products_unique_name on products (franchise_id, lower(regexp_replace(name, '\s+', '', 'g')));

create policy "signed in adds product" on products for insert to authenticated
  with check (created_by = (select auth.uid()));

-- 위시 수는 누구나 볼 수 있게 (위시 목록 자체는 본인만)
create function public.product_wish_counts(p_ids text[]) returns table (product_id text, n bigint)
language sql stable security definer set search_path = '' as $$
  select w.product_id, count(*) from public.wishes w
  where w.product_id = any(p_ids) group by w.product_id
$$;
