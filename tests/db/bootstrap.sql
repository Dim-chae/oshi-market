create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
create table public.admins (user_id uuid primary key references auth.users);
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;
create table public.sellers (id uuid primary key, user_id uuid);
create function public.my_seller_id() returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.sellers where user_id = auth.uid()
$$;
create table public.orders (
  id uuid primary key, buyer_id uuid, seller_id uuid, total integer,
  status text constraint orders_status_check check (status in ('claimed', 'shipped', 'completed')),
  completed_at timestamptz
);
create table public.listings (id uuid primary key, quantity integer, status text);
create table public.order_items (order_id uuid, listing_id uuid, title text);
create table public.notifications (user_id uuid, order_id uuid, title text, body text);
alter table public.orders enable row level security;
create policy "parties read orders" on public.orders for select to authenticated
  using (buyer_id = auth.uid() or seller_id = public.my_seller_id());
grant select on public.orders to authenticated;
insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'),
  ('00000000-0000-0000-0000-000000000004');
insert into public.admins values ('00000000-0000-0000-0000-000000000001');
insert into public.sellers values ('00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000003');
insert into public.orders values ('00000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000010', 12000, 'claimed', null);
insert into public.order_items values ('00000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-000000001000', '테스트 상품');
insert into public.listings values ('00000000-0000-0000-0000-000000001000', 0, 'reserved');

create function public.test_assert(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'assertion: %', message; end if; end;
$$;
create function public.test_rejected(statement text) returns void language plpgsql as $$
declare rejected boolean := false;
begin
  begin execute statement; exception when others then rejected := true; end;
  if not rejected then raise exception 'expected rejection: %', statement; end if;
end;
$$;
