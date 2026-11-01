-- 같은 매물 여러 개: quantity = 남은 수량. 주문 하나에 1개씩 산다
-- 주문 들어가면 1 줄이고, 0이 되면 거래 중(reserved). 취소되면 돌려놓는다

alter table listings add column quantity integer not null default 1 check (quantity >= 0);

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
  where id = any(p_listing_ids) and seller_id = p_seller_id and status = 'active' and quantity > 0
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

  update public.listings
  set quantity = quantity - 1,
      status = case when quantity - 1 = 0 then 'reserved' else status end
  where id = any(p_listing_ids);
  return oid;
end;
$$;

-- 구매확정: 남은 수량이 없으면 판매완료
create or replace function public.complete_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'completed', completed_at = now()
  where id = p_order_id and buyer_id = auth.uid() and status = 'shipped';
  if not found then raise exception 'cannot complete'; end if;
  update public.listings set status = 'sold'
  where id in (select listing_id from public.order_items where order_id = p_order_id)
    and quantity = 0
    and not exists (
      select 1 from public.order_items i join public.orders o on o.id = i.order_id
      where i.listing_id = listings.id and o.status in ('paid', 'accepted', 'shipped'));
end;
$$;

-- 구매자가 일반택배 변경을 거절하면 취소하고 수량을 돌려놓는다
create or replace function public.answer_ship_change(p_order_id uuid, p_accept boolean, p_address text) returns void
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
    update public.listings set quantity = quantity + 1, status = case when status = 'reserved' then 'active' else status end
    where id in (select listing_id from public.order_items where order_id = p_order_id);
  end if;
end;
$$;
