begin;
-- 기존·테스트 주문을 시세에서 제외하고 주문 당시 상품 연결을 보존한다.

alter table public.orders add column is_test boolean not null default true;
alter table public.order_items add column product_id_at_order text;

create function public.guard_order_test_mode() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and not new.is_test)
     or (tg_op = 'UPDATE' and new.is_test is distinct from old.is_test) then
    if auth.role() is distinct from 'service_role' then
      raise exception 'trusted payment server required';
    end if;
  end if;
  return new;
end;
$$;
create trigger guard_order_test_mode before insert or update on public.orders
for each row execute function public.guard_order_test_mode();
revoke all on function public.guard_order_test_mode() from public, anon, authenticated;

-- 외부 키 없이 보존: 카탈로그 삭제·재분류가 과거 주문의 상품을 바꾸지 않는다.
create function public.snapshot_order_product() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.product_id_at_order is distinct from old.product_id_at_order
       or new.listing_id is distinct from old.listing_id
       or new.order_id is distinct from old.order_id
       or new.price is distinct from old.price then
      raise exception 'order item snapshot is immutable';
    end if;
  else
    select p.id into new.product_id_at_order
    from public.listings l join public.products p on p.id = l.product_id
    where l.id = new.listing_id and not l.is_set and p.status = 'approved';
  end if;
  return new;
end;
$$;
create trigger snapshot_order_product before insert or update on public.order_items
for each row execute function public.snapshot_order_product();
revoke all on function public.snapshot_order_product() from public, anon, authenticated;

create index order_items_product_trade on public.order_items (product_id_at_order, order_id)
where product_id_at_order is not null;

create function public.product_recent_trades(p_ids text[])
returns table (product_id text, price integer, completed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if cardinality(p_ids) > 500 then raise exception 'too many products'; end if;
  return query
  select distinct on (i.product_id_at_order)
    i.product_id_at_order,
    round(i.price::numeric * (o.items_total - o.discount) / o.items_total)::integer,
    o.completed_at
  from public.order_items i
  join public.orders o on o.id = i.order_id
  join public.products p on p.id = i.product_id_at_order and p.status = 'approved'
  where i.product_id_at_order = any(p_ids)
    and o.status = 'completed' and o.completed_at is not null
    and not o.is_test and o.test_payment_session_id is null
    and o.items_total > 0 and o.discount between 0 and o.items_total
    and not exists (select 1 from public.claims c where c.order_id = o.id and c.status <> 'withdrawn')
  order by i.product_id_at_order, o.completed_at desc, o.id desc, i.listing_id;
end;
$$;
revoke all on function public.product_recent_trades(text[]) from public, anon, authenticated;
grant execute on function public.product_recent_trades(text[]) to anon, authenticated;

commit;
