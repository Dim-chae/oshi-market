-- 편의점 택배를 체인별로: GS25 반값택배(gs) / CU 알뜰택배(cu) / 세븐일레븐 착한택배(seven). 같은 체인끼리만 주고받는다
-- 택배비는 방법별 jsonb로. 판매자 기본값(sellers.ship_fees) + 매물별 덮어쓰기(listings.ship_fees)

alter table sellers add column ship_fees jsonb not null
  default '{"normal": 3800, "gs": 2000, "cu": 1800, "seven": 1980}';
update sellers set ship_fees = jsonb_build_object(
  'normal', shipping_fee, 'gs', half_shipping_fee, 'cu', 1800, 'seven', 1980);
-- 편의점 택배로 한 번에 보낼 수 있는 최대 개수
alter table sellers add column store_max_count integer not null default 3 check (store_max_count >= 1);
-- 구매자로서 선호하는 편의점
alter table sellers add column preferred_store text check (preferred_store in ('gs', 'cu', 'seven'));

alter table listings add column ship_fees jsonb not null default '{}';
update listings set ship_fees = jsonb_strip_nulls(jsonb_build_object('normal', ship_fee_normal, 'gs', ship_fee_half));
alter table listings drop constraint listings_ship_methods_check;
update listings set ship_methods = array_replace(ship_methods, 'half', 'gs');
alter table listings add constraint listings_ship_methods_check
  check (ship_methods <@ array['normal', 'gs', 'cu', 'seven'] and cardinality(ship_methods) > 0);

alter table orders drop constraint orders_ship_method_check;
update orders set ship_method = 'gs' where ship_method = 'half';
alter table orders add constraint orders_ship_method_check check (ship_method in ('normal', 'gs', 'cu', 'seven'));
-- 편의점 택배면 받을 점포
alter table orders add column pickup_store text;

drop function public.place_order(uuid, uuid[], text, text, text, text, text);

alter table listings drop column ship_fee_normal, drop column ship_fee_half;
alter table sellers drop column shipping_fee, drop column half_shipping_fee;

create function public.place_order(
  p_seller_id uuid,
  p_listing_ids uuid[],
  p_ship_method text,
  p_payment_method text,
  p_name text,
  p_phone text,
  p_address text,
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
  if p_ship_method <> 'normal' and n > s.store_max_count then raise exception 'too many for store shipping'; end if;

  if s.bundle_min_count is not null and n >= s.bundle_min_count then
    disc := round(items * s.bundle_rate);
  end if;
  if s.free_shipping_over is not null and items - disc >= s.free_shipping_over then ship := 0; end if;
  sub := items - disc + ship;
  fee := case when p_payment_method = 'safe' then round(sub * 0.03) else 0 end;

  insert into public.orders (buyer_id, seller_id, payment_method, ship_method, items_total, discount,
    shipping_fee, buyer_fee, total, recipient_name, recipient_phone, recipient_address, pickup_store)
  values (auth.uid(), p_seller_id, p_payment_method, p_ship_method, items, disc, ship, fee, sub + fee,
    p_name, p_phone, p_address, p_pickup_store)
  returning id into oid;

  insert into public.order_items (order_id, listing_id, title, price)
  select oid, l.id, coalesce(p.name, l.title), l.price
  from public.listings l left join public.products p on p.id = l.product_id
  where l.id = any(p_listing_ids);

  update public.listings set status = 'reserved' where id = any(p_listing_ids);
  return oid;
end;
$$;
