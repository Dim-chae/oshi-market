-- 위시리스트: 찾는 굿즈(희귀·한정). 매물이 없어도 등록해두고, 맞는 매물이 올라오면 알림
-- 맞춤: 상품(product_id)이 같거나, 같은 장르에서 이름에 키워드 단어가 전부 들어 있으면
create table wishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  franchise text not null,
  keyword text not null,
  product_id text references products (id),
  created_at timestamptz not null default now(),
  unique (user_id, franchise, keyword)
);
alter table wishes enable row level security;
create policy "own wishes" on wishes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 알림에서 매물로 바로 가게
alter table notifications add column listing_id uuid references listings (id) on delete cascade;

create function public.wish_matches(p_keyword text, p_name text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(bool_and(position(lower(w) in lower(p_name)) > 0), false)
  from regexp_split_to_table(trim(p_keyword), '\s+') w
$$;

create function public.notify_wishes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item text;
begin
  if new.status <> 'active' then return new; end if;
  select coalesce(p.name, new.title) into item from public.products p where p.id = new.product_id;
  item := coalesce(item, new.title);
  insert into public.notifications (user_id, listing_id, title, body)
  select distinct w.user_id, new.id, '위시 매물 등록', item
  from public.wishes w
  left join public.sellers s on s.id = new.seller_id
  where w.user_id is distinct from s.user_id
    and (
      (w.product_id is not null and w.product_id = new.product_id)
      or ((w.franchise = new.franchise_name or w.franchise = any(new.set_franchises))
          and public.wish_matches(w.keyword, item))
    );
  return new;
end;
$$;

create trigger listings_notify_wishes after insert on listings
  for each row execute function public.notify_wishes();
