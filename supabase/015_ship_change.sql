-- 반값택배 개수 제한을 없앤다. 상자가 크면 판매자가 수락할 때 일반택배로 바꿔달라고 요청 (구매자가 차액)
-- 구매자가 동의하면 일반택배로 바꾸고 바로 발송 준비, 거절하면 주문 취소(cancelled)하고 매물은 다시 판매 중

alter table orders drop constraint orders_status_check;
alter table orders add constraint orders_status_check
  check (status in ('paid', 'accepted', 'shipped', 'completed', 'declined', 'cancelled'));
-- 판매자가 요청한 차액. null이면 요청 없음
alter table orders add column ship_change_fee integer;

create or replace function public.place_order(
  p_seller_id uuid,
  p_listing_ids uuid[],
  p_ship_method text,
  p_payment_method text,
  p_name text,
  p_phone text,
  p_address text,
  p_pickup_chain text,
  p_pickup_store text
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
  if p_ship_method = 'half' and not (p_pickup_chain = any(s.store_chains)) then
    raise exception 'store chain not available';
  end if;

  -- 동시에 같은 매물을 사지 않게 잠그고 센다
  perform 1 from public.listings where id = any(p_listing_ids) for update;
  -- 한 상자로 보내니까 제일 비싼 택배비 한 번
  select count(*), coalesce(sum(price), 0),
    max(coalesce((ship_fees ->> p_ship_method)::integer, (s.ship_fees ->> p_ship_method)::integer))
  into n, items, ship
  from public.listings
  where id = any(p_listing_ids) and seller_id = p_seller_id and status = 'active'
    and p_ship_method = any(ship_methods);
  if n = 0 or n <> cardinality(p_listing_ids) then raise exception 'listing not available'; end if;

  if s.bundle_min_count is not null and n >= s.bundle_min_count then
    disc := round(items * s.bundle_rate);
  end if;
  if s.free_shipping_over is not null and items - disc >= s.free_shipping_over then ship := 0; end if;
  sub := items - disc + ship;
  fee := case when p_payment_method = 'safe' then round(sub * 0.03) else 0 end;

  insert into public.orders (buyer_id, seller_id, payment_method, ship_method, items_total, discount,
    shipping_fee, buyer_fee, total, recipient_name, recipient_phone, recipient_address, pickup_chain, pickup_store)
  values (auth.uid(), p_seller_id, p_payment_method, p_ship_method, items, disc, ship, fee, sub + fee,
    p_name, p_phone, p_address,
    case when p_ship_method = 'half' then p_pickup_chain end,
    case when p_ship_method = 'half' then p_pickup_store end)
  returning id into oid;

  insert into public.order_items (order_id, listing_id, title, price)
  select oid, l.id, coalesce(p.name, l.title), l.price
  from public.listings l left join public.products p on p.id = l.product_id
  where l.id = any(p_listing_ids);

  update public.listings set status = 'reserved' where id = any(p_listing_ids);
  return oid;
end;
$$;

alter table sellers drop column store_max_count;

-- 판매자: 반값택배 주문을 일반택배로 바꿔달라고 요청. 차액은 여기서 계산
create function public.request_ship_change(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  s public.sellers;
  ship integer;
begin
  select * into o from public.orders
  where id = p_order_id and seller_id = public.my_seller_id() and status = 'paid'
    and ship_method = 'half' and ship_change_fee is null
  for update;
  if not found then raise exception 'cannot request'; end if;
  select * into s from public.sellers where id = o.seller_id;

  select max(coalesce((l.ship_fees ->> 'normal')::integer, (s.ship_fees ->> 'normal')::integer))
  into ship
  from public.order_items i join public.listings l on l.id = i.listing_id
  where i.order_id = p_order_id;
  if s.free_shipping_over is not null and o.items_total - o.discount >= s.free_shipping_over then ship := 0; end if;

  update public.orders set ship_change_fee = greatest(ship - o.shipping_fee, 0) where id = p_order_id;
end;
$$;

-- 구매자: 바꿀게요(주소 입력, 발송 준비로) / 취소할게요(매물 다시 판매 중)
create function public.answer_ship_change(p_order_id uuid, p_accept boolean, p_address text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  ship integer;
  fee integer;
begin
  select * into o from public.orders
  where id = p_order_id and buyer_id = auth.uid() and status = 'paid' and ship_change_fee is not null
  for update;
  if not found then raise exception 'cannot answer'; end if;

  if p_accept then
    if coalesce(trim(p_address), '') = '' then raise exception 'address required'; end if;
    ship := o.shipping_fee + o.ship_change_fee;
    fee := case when o.payment_method = 'safe' then round((o.items_total - o.discount + ship) * 0.03) else 0 end;
    update public.orders set ship_method = 'normal', shipping_fee = ship, buyer_fee = fee,
      total = o.items_total - o.discount + ship + fee, recipient_address = trim(p_address),
      pickup_chain = null, pickup_store = null, ship_change_fee = null,
      status = 'accepted', accepted_at = now()
    where id = p_order_id;
  else
    update public.orders set status = 'cancelled' where id = p_order_id;
    update public.listings set status = 'active'
    where id in (select listing_id from public.order_items where order_id = p_order_id);
  end if;
end;
$$;
