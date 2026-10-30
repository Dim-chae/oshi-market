-- 오시마켓 1차 스키마. Supabase SQL Editor에서 한 번 실행

create table franchises (
  id text primary key,
  name text not null
);

create table products (
  id text primary key,
  franchise_id text not null references franchises (id),
  name text not null,
  type text not null check (type in ('plush', 'mascot', 'figure', 'acrylic', 'badge', 'etc')),
  series text
);

create table sellers (
  id uuid primary key default gen_random_uuid(),
  -- 로그인 붙이면 연결
  user_id uuid unique references auth.users (id),
  nickname text not null,
  shipping_fee integer not null default 3800,
  free_shipping_over integer,
  bundle_min_count integer,
  bundle_rate numeric(3, 2)
);

create table listings (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references products (id),
  seller_id uuid not null references sellers (id),
  price integer not null check (price > 0),
  body_grade text not null check (body_grade in ('A', 'B', 'C')),
  box_grade text not null check (box_grade in ('A', 'B', 'C', 'none')),
  sealed boolean not null default false,
  memo text,
  status text not null default 'active' check (status in ('active', 'sold', 'hidden')),
  created_at timestamptz not null default now()
);

create index listings_product_active on listings (product_id) where status = 'active';

-- 읽기는 누구나. 쓰기는 로그인 붙인 뒤에 정책 추가
alter table franchises enable row level security;
alter table products enable row level security;
alter table sellers enable row level security;
alter table listings enable row level security;

create policy "public read" on franchises for select using (true);
create policy "public read" on products for select using (true);
create policy "public read" on sellers for select using (true);
create policy "public read" on listings for select using (true);

-- 샘플 데이터 (실제 카탈로그 아님)
insert into franchises (id, name) values ('chiikawa', '치이카와');

insert into products (id, franchise_id, name, type, series) values
  ('p1', 'chiikawa', '치이카와 누이 S', 'plush', '누이'),
  ('p2', 'chiikawa', '하치와레 누이 S', 'plush', '누이'),
  ('p3', 'chiikawa', '우사기 누이 S', 'plush', '누이'),
  ('p4', 'chiikawa', '치이카와 마스코트 키링', 'mascot', '마스코트'),
  ('p5', 'chiikawa', '우사기 마스코트 키링', 'mascot', '마스코트'),
  ('p6', 'chiikawa', '모몽가 마스코트 키링', 'mascot', '마스코트'),
  ('p7', 'chiikawa', '하치와레 아크릴 스탠드', 'acrylic', null),
  ('p8', 'chiikawa', '쿠리만쥬 캔뱃지', 'badge', null);

insert into sellers (id, nickname, shipping_fee, free_shipping_over, bundle_min_count, bundle_rate) values
  ('00000000-0000-0000-0000-000000000001', '피규어상자', 3800, 30000, 2, 0.10),
  ('00000000-0000-0000-0000-000000000002', '모몽가', 3500, null, null, null),
  ('00000000-0000-0000-0000-000000000003', '우사기', 3800, null, 2, 0.05);

insert into listings (product_id, seller_id, price, body_grade, box_grade, sealed, memo, created_at) values
  ('p1', '00000000-0000-0000-0000-000000000001', 19000, 'A', 'none', true, '택 그대로 있어요', '2026-10-30'),
  ('p1', '00000000-0000-0000-0000-000000000002', 15000, 'B', 'none', false, '전시만 했어요. 먼지 털어서 보내요', '2026-10-29'),
  ('p1', '00000000-0000-0000-0000-000000000003', 17000, 'A', 'none', false, null, '2026-10-28'),
  ('p3', '00000000-0000-0000-0000-000000000001', 21000, 'A', 'none', true, null, '2026-10-30'),
  ('p5', '00000000-0000-0000-0000-000000000003', 9000, 'A', 'A', true, null, '2026-10-31'),
  ('p5', '00000000-0000-0000-0000-000000000002', 8000, 'B', 'B', false, '포장 비닐 살짝 구겨짐', '2026-10-27'),
  ('p6', '00000000-0000-0000-0000-000000000001', 11000, 'A', 'A', true, null, '2026-10-26'),
  ('p7', '00000000-0000-0000-0000-000000000002', 7000, 'A', 'C', false, '박스 모서리 눌림', '2026-10-25');
