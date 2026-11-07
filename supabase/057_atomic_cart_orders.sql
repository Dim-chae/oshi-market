begin;

create table public.cart_order_requests (
  buyer_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  request_hash text not null,
  order_ids uuid[] not null default '{}',
  primary key (buyer_id, request_id)
);
alter table public.cart_order_requests enable row level security;
revoke all on public.cart_order_requests from public, anon, authenticated;

create function public.place_cart_order(p_request_id uuid, p_groups jsonb, p_payment_method text)
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare
  buyer uuid := auth.uid();
  fingerprint text;
  stored public.cart_order_requests%rowtype;
  item jsonb;
  result uuid[] := '{}';
  listing_ids uuid[];
begin
  if buyer is null then raise exception 'authentication required'; end if;
  if p_request_id is null or jsonb_typeof(p_groups) is distinct from 'array'
    or p_payment_method is null or p_payment_method not in ('safe', 'direct') then
    raise exception 'invalid cart request';
  end if;
  if jsonb_array_length(p_groups) not between 1 and 20 then raise exception 'invalid cart size'; end if;
  fingerprint := encode(sha256(convert_to(p_payment_method || p_groups::text, 'UTF8')), 'hex');
  insert into public.cart_order_requests(buyer_id, request_id, request_hash)
    values(buyer, p_request_id, fingerprint) on conflict do nothing;
  select * into strict stored from public.cart_order_requests
    where buyer_id = buyer and request_id = p_request_id for update;
  if stored.request_hash <> fingerprint then raise exception 'cart request changed'; end if;
  if cardinality(stored.order_ids) > 0 then return stored.order_ids; end if;
  if (select count(distinct (value->>'p_seller_id')::uuid) from jsonb_array_elements(p_groups)) <> jsonb_array_length(p_groups) then
    raise exception 'duplicate or missing seller';
  end if;
  -- Stable seller order reduces lock-order inversions between batches.
  for item in select value from jsonb_array_elements(p_groups) order by value->>'p_seller_id' loop
    if jsonb_typeof(item->'p_listing_ids') is distinct from 'array' then raise exception 'invalid cart listings'; end if;
    if jsonb_array_length(item->'p_listing_ids') not between 1 and 100 then raise exception 'invalid cart listings'; end if;
    select array_agg(id::uuid order by id) into listing_ids from jsonb_array_elements_text(item->'p_listing_ids') as ids(id);
    if cardinality(listing_ids) <> (select count(distinct id) from unnest(listing_ids) as ids(id)) then
      raise exception 'duplicate cart listing';
    end if;
    result := array_append(result, public.place_order(
      (item->>'p_seller_id')::uuid, listing_ids, item->>'p_ship_method', p_payment_method,
      item->>'p_name', item->>'p_phone', item->>'p_address', item->>'p_pickup_chain', item->>'p_pickup_store'
    ));
  end loop;
  update public.cart_order_requests set order_ids = result where buyer_id = buyer and request_id = p_request_id;
  return result;
end;
$$;
revoke all on function public.place_cart_order(uuid, jsonb, text) from public, anon;
grant execute on function public.place_cart_order(uuid, jsonb, text) to authenticated;

commit;
