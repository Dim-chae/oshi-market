-- 사용자 상품 등록 → "등록 요청". 운영자가 정식 이름으로 고쳐 승인하거나, 기존 상품에 합치거나, 거절
-- 사용자가 쓴 이름은 별명(aliases)으로 남겨 검색에 쓴다
alter table products add column status text not null default 'approved' check (status in ('approved', 'pending'));
alter table products add column aliases text[] not null default '{}';

create table admins (user_id uuid primary key references auth.users (id));
alter table admins enable row level security;
insert into admins values ('8dbd3333-bf78-4742-b215-a8e6c2d86fb6');

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

-- 승인된 것만 공개. 요청한 사람·운영자는 대기 중인 것도 본다
drop policy "public read" on products;
create policy "read products" on products for select
  using (status = 'approved' or created_by = (select auth.uid()) or (select public.is_admin()));
drop policy "signed in adds product" on products;
create policy "request product" on products for insert to authenticated
  with check (created_by = (select auth.uid()) and status = 'pending' and photo is not null);

-- 운영자: 정식 이름으로 승인
create function public.approve_product(p_id text, p_name text, p_character text, p_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.products;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into p from public.products where id = p_id and status = 'pending';
  if not found then raise exception 'not pending'; end if;
  update public.products set
    name = trim(p_name), character = nullif(trim(p_character), ''), type = p_type, status = 'approved',
    aliases = case when trim(p_name) <> p.name then array_append(p.aliases, p.name) else p.aliases end
  where id = p_id;
  insert into public.notifications (user_id, title, body)
  select p.created_by, '상품 등록 완료', trim(p_name) where p.created_by is not null;
end;
$$;

-- 운영자: 기존 상품에 합치기 (위시 옮기고 요청 이름은 별명으로)
create function public.merge_product(p_id text, p_into text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.products;
  target text;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into p from public.products where id = p_id and status = 'pending';
  if not found then raise exception 'not pending'; end if;
  select name into target from public.products where id = p_into and status = 'approved';
  if target is null then raise exception 'no target'; end if;
  delete from public.wishes w using public.wishes o
    where w.product_id = p_id and o.product_id = p_into and o.user_id = w.user_id;
  update public.wishes set product_id = p_into where product_id = p_id;
  update public.products set aliases = array_append(aliases, p.name) where id = p_into and not (p.name = any(aliases));
  delete from public.products where id = p_id;
  insert into public.notifications (user_id, title, body)
  select p.created_by, '상품 등록 완료', target where p.created_by is not null;
end;
$$;

-- 운영자: 거절 (위시도 같이 지움)
create function public.reject_product(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.products;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into p from public.products where id = p_id and status = 'pending';
  if not found then raise exception 'not pending'; end if;
  delete from public.wishes where product_id = p_id;
  delete from public.products where id = p_id;
  insert into public.notifications (user_id, title, body)
  select p.created_by, '상품 등록 요청 반려', p.name where p.created_by is not null;
end;
$$;
