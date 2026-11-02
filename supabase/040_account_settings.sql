begin;
create table public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  wish_alerts boolean not null default true,
  unread_badge boolean not null default true
);
alter table public.notification_preferences enable row level security;
create policy "own notification preferences" on public.notification_preferences for all to authenticated
  using (user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
revoke all on public.notification_preferences from public,anon,authenticated;
grant select,insert,update on public.notification_preferences to authenticated;
create function public.filter_optional_notification() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.title='위시 매물 등록' and exists(select 1 from public.notification_preferences where user_id=new.user_id and not wish_alerts) then return null; end if;
  return new;
end;
$$;
create trigger optional_notification_filter before insert on public.notifications
for each row execute function public.filter_optional_notification();

create table public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null default '' check(length(reason)<=1000),
  status text not null default 'pending' check(status in ('pending','cancelled')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check((status='cancelled')=(cancelled_at is not null))
);
create unique index one_pending_withdrawal on public.withdrawal_requests(user_id) where status='pending';
alter table public.withdrawal_requests enable row level security;
create policy "own or admin withdrawal read" on public.withdrawal_requests for select to authenticated
  using(user_id=(select auth.uid()) or (select public.is_admin()));
revoke all on public.withdrawal_requests from public,anon,authenticated;
grant select on public.withdrawal_requests to authenticated;
create function public.withdrawal_blocker() returns text
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if public.is_admin() and (select count(*) from public.admins)<=1 then return 'last_admin'; end if;
  if exists(select 1 from public.orders o left join public.sellers s on s.id=o.seller_id
    where (o.buyer_id=auth.uid() or s.user_id=auth.uid()) and o.status in ('paid','accepted','shipped','claimed')) then return 'active_orders'; end if;
  return null;
end;
$$;
create function public.request_withdrawal(p_reason text default '') returns uuid
language plpgsql security definer set search_path='' as $$
declare v_blocker text; v_id uuid;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if p_reason is null or length(trim(p_reason))>1000 then raise exception 'bad reason'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  select id into v_id from public.withdrawal_requests where user_id=auth.uid() and status='pending';
  if found then return v_id; end if;
  v_blocker:=public.withdrawal_blocker();
  if v_blocker is not null then raise exception '%',v_blocker; end if;
  insert into public.withdrawal_requests(user_id,reason) values(auth.uid(),trim(p_reason)) returning id into v_id;
  insert into public.notifications(user_id,title,body)
    select user_id,'회원 탈퇴 신청','운영자 확인 대기' from public.admins;
  return v_id;
end;
$$;
create function public.cancel_withdrawal(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  update public.withdrawal_requests set status='cancelled',cancelled_at=now()
    where id=p_id and user_id=auth.uid() and status='pending';
  if not found then raise exception 'not pending'; end if;
end;
$$;
revoke all on function public.withdrawal_blocker() from public,anon;
revoke all on function public.request_withdrawal(text) from public,anon;
revoke all on function public.cancel_withdrawal(uuid) from public,anon;
grant execute on function public.withdrawal_blocker() to authenticated;
grant execute on function public.request_withdrawal(text) to authenticated;
grant execute on function public.cancel_withdrawal(uuid) to authenticated;
create function public.admin_withdrawals() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(to_jsonb(q)) from (
    select r.id,r.user_id,r.reason,r.created_at,s.nickname from public.withdrawal_requests r
    left join public.sellers s on s.user_id=r.user_id where r.status='pending' order by r.created_at limit 100
  ) q),'[]'::jsonb);
end;
$$;
revoke all on function public.admin_withdrawals() from public,anon;
grant execute on function public.admin_withdrawals() to authenticated;
commit;
