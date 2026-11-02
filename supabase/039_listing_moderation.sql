begin;

create table public.seller_verifications (
  seller_id uuid primary key references public.sellers(id),
  created_at timestamptz not null default now()
);
alter table public.seller_verifications enable row level security;
create policy "public verification read" on public.seller_verifications for select using (true);
revoke all on public.seller_verifications from public, anon, authenticated;
grant select on public.seller_verifications to anon, authenticated;

alter table public.listings add column removed_at timestamptz;
create table public.listing_moderations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id),
  actor_id uuid not null references auth.users(id),
  action text not null check (action in ('remove','classify')),
  reason text not null check (length(trim(reason)) between 1 and 2000),
  before_data jsonb not null,
  after_data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.listing_moderations enable row level security;
create policy "admin moderation read" on public.listing_moderations for select to authenticated using ((select public.is_admin()));
revoke all on public.listing_moderations from public, anon, authenticated;
grant select on public.listing_moderations to authenticated;

create policy "removed listing visibility" on public.listings as restrictive for select
using (removed_at is null or seller_id = (select public.my_seller_id()) or (select public.is_admin()));

-- 주문 취소·만료 함수가 수량을 돌려줘도 운영 삭제 매물을 재노출하지 않는다.
create function public.guard_removed_listing() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.removed_at is not null then raise exception 'removed listing retained'; end if;
    return old;
  end if;
  if current_user in ('anon','authenticated') then
    if tg_op = 'INSERT' then
      if new.removed_at is not null then raise exception 'moderation only'; end if;
    elsif new.removed_at is distinct from old.removed_at then raise exception 'moderation only';
    end if;
  end if;
  if tg_op = 'UPDATE' and old.removed_at is not null then new.removed_at := old.removed_at; end if;
  if new.removed_at is not null then new.status := 'hidden'; end if;
  return new;
end;
$$;
create trigger listing_removal_guard before insert or update or delete on public.listings
for each row execute function public.guard_removed_listing();

create function public.admin_listings(p_query text default '', p_removed boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(to_jsonb(q)) from (
    select l.id, coalesce(p.name,l.title,'판매글') as name, s.nickname, l.status, l.removed_at,
      l.product_id, l.franchise_name, l.character, l.goods_type, l.is_set, l.set_franchises, l.set_characters
    from public.listings l join public.sellers s on s.id=l.seller_id left join public.products p on p.id=l.product_id
    where (l.removed_at is not null)=p_removed and
      (coalesce(p_query,'')='' or position(lower(trim(p_query)) in lower(coalesce(p.name,l.title,'') || ' ' || s.nickname || ' ' || l.id::text))>0)
    order by l.created_at desc, l.id limit 100
  ) q), '[]'::jsonb);
end;
$$;

create function public.moderate_listing(p_id uuid, p_action text, p_reason text,
  p_product_id text default null, p_franchise_name text default null, p_character text default null,
  p_goods_type text default null, p_set_franchises text[] default '{}', p_set_characters text[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.listings;
  p public.products;
  v_user uuid;
  v_name text;
  v_franchise text := trim(p_franchise_name);
  v_character text := nullif(trim(p_character),'');
  v_type text := p_goods_type;
  v_after jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_reason is null or length(trim(p_reason)) not between 1 and 2000 then raise exception 'bad reason'; end if;
  select * into l from public.listings where id=p_id for update;
  if not found or l.removed_at is not null then raise exception 'listing unavailable'; end if;
  select user_id into v_user from public.sellers where id=l.seller_id;
  select coalesce((select name from public.products where id=l.product_id), l.title, '판매글') into v_name;
  if p_action='remove' then
    update public.listings set removed_at=now(), status='hidden' where id=l.id;
  elsif p_action='classify' then
    if l.is_set then
      if p_product_id is not null or coalesce(cardinality(p_set_franchises),0)=0 then raise exception 'bad set'; end if;
      if exists(select 1 from unnest(p_set_franchises) n where not exists(select 1 from public.franchises f where f.name=n))
        or exists(select 1 from unnest(p_set_characters) n where not exists(select 1 from public.characters c join public.franchises f on f.id=c.franchise_id where c.name=n and f.name=any(p_set_franchises))) then raise exception 'bad classification'; end if;
      v_franchise := p_set_franchises[1]; v_character := null;
    elsif p_product_id is not null then
      select * into p from public.products where id=p_product_id and status='approved';
      if not found then raise exception 'bad product'; end if;
      select name into v_franchise from public.franchises where id=p.franchise_id;
      v_character := p.character; v_type := p.type;
    else
      if not exists(select 1 from public.franchises where name=v_franchise) then raise exception 'bad genre'; end if;
      if v_character is not null and not exists(select 1 from public.characters c join public.franchises f on f.id=c.franchise_id where f.name=v_franchise and c.name=v_character) then raise exception 'bad character'; end if;
      if l.title is null or trim(l.title)='' then
        update public.listings set title=v_name where id=l.id;
      end if;
    end if;
    if v_type is null or v_type not in ('plush','mascot','figure','acrylic','badge','stationery','living','bag','apparel','etc') then raise exception 'bad type'; end if;
    update public.listings set product_id=p_product_id, franchise_name=v_franchise, character=v_character, goods_type=v_type,
      set_franchises=case when l.is_set then p_set_franchises else '{}' end,
      set_characters=case when l.is_set then coalesce(p_set_characters,'{}') else '{}' end where id=l.id;
  else raise exception 'bad action';
  end if;
  select to_jsonb(x) into v_after from public.listings x where id=l.id;
  insert into public.listing_moderations(listing_id,actor_id,action,reason,before_data,after_data)
    values(l.id,auth.uid(),p_action,trim(p_reason),to_jsonb(l),v_after);
  if v_user is not null then
    insert into public.notifications(user_id,title,body) values(v_user,
      case when p_action='remove' then '판매글 삭제' else '판매글 분류 변경' end,
      v_name || E'\n사유: ' || trim(p_reason));
  end if;
end;
$$;
revoke all on function public.admin_listings(text,boolean) from public, anon;
revoke all on function public.moderate_listing(uuid,text,text,text,text,text,text,text[],text[]) from public, anon;
grant execute on function public.admin_listings(text,boolean) to authenticated;
grant execute on function public.moderate_listing(uuid,text,text,text,text,text,text,text[],text[]) to authenticated;
commit;
