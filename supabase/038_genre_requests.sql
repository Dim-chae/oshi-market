begin;

create table public.genre_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id),
  name text not null check (length(trim(name)) between 1 and 80),
  normalized_name text generated always as (lower(regexp_replace(name, '\s+', '', 'g'))) stored,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  franchise_id text references public.franchises (id),
  reviewed_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check ((status = 'approved') = (franchise_id is not null)),
  check ((status = 'pending') = (reviewed_at is null)),
  check ((status = 'pending') = (reviewed_by is null))
);
create unique index genre_requests_own_pending on public.genre_requests (user_id, normalized_name) where status = 'pending';
create index genre_requests_queue on public.genre_requests (created_at) where status = 'pending';
alter table public.genre_requests enable row level security;
create policy "own or admin reads genre requests" on public.genre_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
revoke all on public.genre_requests from public, anon, authenticated;
grant select on public.genre_requests to authenticated;

create function public.request_genre(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := trim(regexp_replace(p_name, '\s+', ' ', 'g'));
  v_normalized text := lower(regexp_replace(p_name, '\s+', '', 'g'));
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if v_name is null or length(v_name) not between 1 and 80 then raise exception 'bad name'; end if;
  if exists (
    select 1 from public.franchises f
    where lower(regexp_replace(f.name, '\s+', '', 'g')) = v_normalized
      or exists (select 1 from unnest(f.aliases) a where lower(regexp_replace(a, '\s+', '', 'g')) = v_normalized)
  ) then raise exception 'genre exists'; end if;
  insert into public.genre_requests (user_id, name) values (auth.uid(), v_name)
    on conflict (user_id, normalized_name) where status = 'pending'
    do update set name = genre_requests.name
    returning id into v_id;
  return v_id;
end;
$$;

create function public.review_genre_request(p_id uuid, p_action text, p_name text default null, p_into text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.genre_requests;
  v_name text := trim(regexp_replace(p_name, '\s+', ' ', 'g'));
  v_id text;
  v_title text;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into r from public.genre_requests where id = p_id and status = 'pending' for update;
  if not found then raise exception 'not pending'; end if;
  if p_action = 'approve' then
    if v_name is null or length(v_name) not between 1 and 80 then raise exception 'bad name'; end if;
    -- 기존 이름·별명과 새 장르 승인이 경합하지 않도록 운영자 승인을 직렬화한다.
    lock table public.franchises in share row exclusive mode;
    if exists (
      select 1 from public.franchises f
      where lower(regexp_replace(f.name, '\s+', '', 'g')) in (lower(regexp_replace(v_name, '\s+', '', 'g')), r.normalized_name)
        or exists (select 1 from unnest(f.aliases) a where lower(regexp_replace(a, '\s+', '', 'g')) in (lower(regexp_replace(v_name, '\s+', '', 'g')), r.normalized_name))
    ) then raise exception 'genre exists'; end if;
    v_id := gen_random_uuid()::text;
    insert into public.franchises (id, name, aliases) values (v_id, v_name,
      case when r.name <> v_name then array[r.name] else '{}'::text[] end);
  elsif p_action = 'link' then
    lock table public.franchises in share row exclusive mode;
    select id, name into v_id, v_name from public.franchises where id = p_into;
    if not found then raise exception 'no target'; end if;
    -- 다른 정식 이름·별명을 가져오지 않고 요청 이름만 별명으로 추가한다.
    if exists (select 1 from public.franchises f where f.id <> v_id and
      (lower(regexp_replace(f.name, '\s+', '', 'g')) = r.normalized_name or
      exists (select 1 from unnest(f.aliases) a where lower(regexp_replace(a, '\s+', '', 'g')) = r.normalized_name)))
      then raise exception 'alias conflict'; end if;
    update public.franchises set aliases = array_append(coalesce(aliases, '{}'), r.name)
      where id = v_id and lower(regexp_replace(name, '\s+', '', 'g')) <> r.normalized_name
      and not exists (select 1 from unnest(aliases) a where lower(regexp_replace(a, '\s+', '', 'g')) = r.normalized_name);
  elsif p_action <> 'reject' or p_action is null then
    raise exception 'bad action';
  end if;
  update public.genre_requests set status = case when p_action = 'reject' then 'rejected' else 'approved' end,
    franchise_id = v_id, reviewed_by = auth.uid(), reviewed_at = now() where id = r.id;
  v_title := case when p_action = 'reject' then '장르 등록 요청 거절' else '장르 등록 완료' end;
  insert into public.notifications (user_id, title, body) values (r.user_id, v_title,
    case when p_action = 'reject' then r.name else v_name end);
  return v_id;
end;
$$;
revoke all on function public.request_genre(text) from public, anon;
revoke all on function public.review_genre_request(uuid, text, text, text) from public, anon;
grant execute on function public.request_genre(text) to authenticated;
grant execute on function public.review_genre_request(uuid, text, text, text) to authenticated;

commit;
