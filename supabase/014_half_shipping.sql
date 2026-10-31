-- 배송 방법을 일반택배 / 반값택배 두 개로. 반값택배를 어느 편의점으로 보낼 수 있는지는 판매자 설정(store_chains)
-- 구매자는 주문할 때 판매자가 켜둔 편의점 중에서 받을 곳(pickup_chain)을 고른다

alter table sellers add column store_chains text[] not null default '{gs,cu,seven}'
  check (store_chains <@ array['gs', 'cu', 'seven'] and cardinality(store_chains) > 0);
update sellers set ship_fees = jsonb_build_object('normal', ship_fees -> 'normal', 'half', ship_fees -> 'gs');
alter table sellers alter column ship_fees set default '{"normal": 3800, "half": 2000}';

alter table listings drop constraint listings_ship_methods_check;
update listings set ship_methods = (
  select array_agg(distinct case when m = 'normal' then 'normal' else 'half' end) from unnest(ship_methods) m);
update listings set ship_fees = jsonb_strip_nulls(jsonb_build_object('normal', ship_fees -> 'normal', 'half', ship_fees -> 'gs'));
alter table listings add constraint listings_ship_methods_check
  check (ship_methods <@ array['normal', 'half'] and cardinality(ship_methods) > 0);

alter table orders add column pickup_chain text check (pickup_chain in ('gs', 'cu', 'seven'));
alter table orders drop constraint orders_ship_method_check;
update orders set pickup_chain = ship_method, ship_method = 'half' where ship_method in ('gs', 'cu', 'seven');
alter table orders add constraint orders_ship_method_check check (ship_method in ('normal', 'half'));

drop function public.place_order(uuid, uuid[], text, text, text, text, text, text);

create function public.place_order(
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
  if p_ship_method = 'half' and n > s.store_max_count then raise exception 'too many for half shipping'; end if;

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
