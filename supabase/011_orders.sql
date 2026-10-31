-- 오시마켓 11차: 주문 흐름. 결제(테스트) → 판매자 수락(24시간) → 송장 입력 → 구매확정
-- 상태 바꾸기는 함수로만 (누가 언제 무엇을 바꿀 수 있는지 DB에서 지킨다)

alter table listings drop constraint listings_status_check;
alter table listings add constraint listings_status_check
  check (status in ('active', 'reserved', 'sold', 'hidden'));

create table orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users (id),
  seller_id uuid not null references sellers (id),
  -- paid: 수락 대기 / accepted: 발송 대기 / shipped: 배송 중 / completed: 구매확정 / declined: 판매자가 거절(환불)
  status text not null default 'paid' check (status in ('paid', 'accepted', 'shipped', 'completed', 'declined')),
  payment_method text not null check (payment_method in ('safe', 'direct')),
  ship_method text not null check (ship_method in ('normal', 'half')),
  items_total integer not null,
  discount integer not null,
  shipping_fee integer not null,
  buyer_fee integer not null,
  total integer not null,
  recipient_name text not null,
  recipient_phone text not null,
  recipient_address text not null,
  tracking_company text,
  tracking_number text,
  created_at timestamptz not null default now(),
  accept_by timestamptz not null default now() + interval '24 hours',
  accepted_at timestamptz,
  shipped_at timestamptz,
  completed_at timestamptz
);

create table order_items (
  order_id uuid not null references orders (id) on delete cascade,
  listing_id uuid not null references listings (id),
  title text not null,
  price integer not null,
  primary key (order_id, listing_id)
);

-- 직접 계좌이체용 판매자 계좌. 공개 테이블(sellers)에 두지 않는다
create table seller_bank (
  seller_id uuid primary key references sellers (id),
  bank text not null,
  account text not null,
  holder text not null
);

alter table orders enable row level security;
alter table order_items enable row level security;
alter table seller_bank enable row level security;

create function public.my_seller_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.sellers where user_id = auth.uid()
$$;

create policy "buyer or seller reads order" on orders for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select public.my_seller_id()));

create policy "buyer or seller reads items" on order_items for select to authenticated
  using (order_id in (select id from orders));

create policy "own bank" on seller_bank for all to authenticated
  using (seller_id = (select public.my_seller_id()))
  with check (seller_id = (select public.my_seller_id()));

-- 주문 넣기: 판매자 한 명 몫. 금액은 여기서 다시 계산한다 (화면 값은 믿지 않음)
create function public.place_order(
  p_seller_id uuid,
  p_listing_ids uuid[],
  p_ship_method text,
  p_payment_method text,
  p_name text,
  p_phone text,
  p_address text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.sellers;
  n integer;
  items integer;
  disc integer := 0;
  ship integer;
  fee integer;
  sub integer;
  oid uuid;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  select * into s from public.sellers where id = p_seller_id;
  if s.user_id = auth.uid() then raise exception 'cannot buy own listing'; end if;

  -- 동시에 같은 매물을 사지 않게 잠그고 센다
  perform 1 from public.listings where id = any(p_listing_ids) for update;
  select count(*), coalesce(sum(price), 0) into n, items
  from public.listings
  where id = any(p_listing_ids) and seller_id = p_seller_id and status = 'active'
    and p_ship_method = any(ship_methods);
  if n = 0 or n <> cardinality(p_listing_ids) then raise exception 'listing not available'; end if;

  if s.bundle_min_count is not null and n >= s.bundle_min_count then
    disc := round(items * s.bundle_rate);
  end if;
  ship := case when p_ship_method = 'half' then s.half_shipping_fee else s.shipping_fee end;
  if s.free_shipping_over is not null and items - disc >= s.free_shipping_over then ship := 0; end if;
  sub := items - disc + ship;
  fee := case when p_payment_method = 'safe' then round(sub * 0.03) else 0 end;

  insert into public.orders (buyer_id, seller_id, payment_method, ship_method, items_total, discount,
    shipping_fee, buyer_fee, total, recipient_name, recipient_phone, recipient_address)
  values (auth.uid(), p_seller_id, p_payment_method, p_ship_method, items, disc, ship, fee, sub + fee,
    p_name, p_phone, p_address)
  returning id into oid;

  insert into public.order_items (order_id, listing_id, title, price)
  select oid, l.id, coalesce(p.name, l.title), l.price
  from public.listings l left join public.products p on p.id = l.product_id
  where l.id = any(p_listing_ids);

  update public.listings set status = 'reserved' where id = any(p_listing_ids);
  return oid;
end;
$$;

-- 판매자: 보낼게요 / 없어요
create function public.respond_order(p_order_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_accept then
    update public.orders set status = 'accepted', accepted_at = now()
    where id = p_order_id and seller_id = public.my_seller_id() and status = 'paid';
  else
    update public.orders set status = 'declined'
    where id = p_order_id and seller_id = public.my_seller_id() and status = 'paid';
    -- 없다고 했으니 다시 팔지 않게 숨김
    update public.listings set status = 'hidden'
    where id in (select listing_id from public.order_items where order_id = p_order_id);
  end if;
  if not found then raise exception 'cannot respond'; end if;
end;
$$;

-- 판매자: 송장 입력
create function public.ship_order(p_order_id uuid, p_company text, p_number text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders
  set status = 'shipped', shipped_at = now(), tracking_company = p_company, tracking_number = p_number
  where id = p_order_id and seller_id = public.my_seller_id() and status = 'accepted';
  if not found then raise exception 'cannot ship'; end if;
end;
$$;

-- 구매자: 구매확정 → 매물은 판매완료
create function public.complete_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'completed', completed_at = now()
  where id = p_order_id and buyer_id = auth.uid() and status = 'shipped';
  if not found then raise exception 'cannot complete'; end if;
  update public.listings set status = 'sold'
  where id in (select listing_id from public.order_items where order_id = p_order_id);
end;
$$;

-- 직접 계좌이체 주문의 구매자에게만, 판매자가 수락한 뒤에 계좌를 보여준다
create function public.order_bank(p_order_id uuid) returns table (bank text, account text, holder text)
language sql stable security definer set search_path = '' as $$
  select b.bank, b.account, b.holder
  from public.orders o join public.seller_bank b on b.seller_id = o.seller_id
  where o.id = p_order_id and o.buyer_id = auth.uid() and o.payment_method = 'direct'
    and o.status in ('accepted', 'shipped', 'completed')
$$;

-- 주문 목록에서 상대 닉네임 보여주기용
create function public.order_buyer_nickname(p_order_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(s.nickname, '구매자')
  from public.orders o left join public.sellers s on s.user_id = o.buyer_id
  where o.id = p_order_id and o.seller_id = public.my_seller_id()
$$;
