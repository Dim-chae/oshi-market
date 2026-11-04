begin;

create table public.photo_contribution_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 first_listing_id uuid references public.listings(id) on delete set null,
 offered_at timestamptz,
 allowed boolean,
 policy_version integer not null default 1 check(policy_version=1),
 decided_at timestamptz,
 check ((allowed is null) = (decided_at is null))
);
create table public.photo_contribution_decisions (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 allowed boolean not null,
 policy_version integer not null check(policy_version=1),
 decided_at timestamptz not null default now()
);
alter table public.photo_contribution_preferences enable row level security;
alter table public.photo_contribution_decisions enable row level security;
revoke all on public.photo_contribution_preferences,public.photo_contribution_decisions from public,anon,authenticated;
grant select on public.photo_contribution_preferences,public.photo_contribution_decisions to authenticated;
create policy own_preferences on public.photo_contribution_preferences for select to authenticated using(user_id=(select auth.uid()));
create policy own_decisions on public.photo_contribution_decisions for select to authenticated using(user_id=(select auth.uid()));
create policy withdrawal_access on public.photo_contribution_preferences as restrictive for all to authenticated using((select public.withdrawal_access_allowed())) with check((select public.withdrawal_access_allowed()));
create policy withdrawal_access on public.photo_contribution_decisions as restrictive for all to authenticated using((select public.withdrawal_access_allowed())) with check((select public.withdrawal_access_allowed()));
create trigger withdrawal_write_guard before insert or update or delete on public.photo_contribution_preferences for each row execute function public.guard_withdrawn_write();
create trigger withdrawal_write_guard before insert or update or delete on public.photo_contribution_decisions for each row execute function public.guard_withdrawn_write();

create function public.my_photo_contribution() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.withdrawal_access_allowed() then raise exception 'Access denied'; end if;
 select jsonb_build_object('allowed',p.allowed,'first_listing_id',p.first_listing_id,'policy_version',p.policy_version,'decided_at',p.decided_at) into result from public.photo_contribution_preferences p where p.user_id=auth.uid();
 return coalesce(result,jsonb_build_object('allowed',null,'first_listing_id',null,'policy_version',1,'decided_at',null));
end $$;

create function public.offer_photo_contribution(p_listing uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.withdrawal_access_allowed() then raise exception 'Access denied'; end if;
 if not exists(select 1 from public.listings l join public.sellers s on s.id=l.seller_id where l.id=p_listing and s.user_id=auth.uid() and l.status='active') then raise exception 'Listing unavailable'; end if;
 insert into public.photo_contribution_preferences(user_id,first_listing_id,offered_at) values(auth.uid(),p_listing,now()) on conflict(user_id) do nothing;
 return exists(select 1 from public.photo_contribution_preferences p where p.user_id=auth.uid() and p.first_listing_id=p_listing and p.allowed is null);
end $$;

create function public.set_photo_contribution(p_allowed boolean,p_expected_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.withdrawal_access_allowed() or auth.uid() is distinct from p_expected_user or p_allowed is null then raise exception 'Access denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,55));
 insert into public.photo_contribution_preferences(user_id,allowed,policy_version,decided_at) values(auth.uid(),p_allowed,1,now()) on conflict(user_id) do update set allowed=excluded.allowed,policy_version=excluded.policy_version,decided_at=excluded.decided_at;
 insert into public.photo_contribution_decisions(user_id,allowed,policy_version) values(auth.uid(),p_allowed,1);
end $$;
revoke all on function public.my_photo_contribution(),public.offer_photo_contribution(uuid),public.set_photo_contribution(boolean,uuid) from public,anon,authenticated;
grant execute on function public.my_photo_contribution(),public.offer_photo_contribution(uuid),public.set_photo_contribution(boolean,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
