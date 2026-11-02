begin;

create table public.listing_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id),
  listing_id uuid references public.listings(id) on delete set null,
  listing_title text not null,
  reason text not null check (reason in ('counterfeit','prohibited','fraud','abuse','other')),
  details text not null check (length(details) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending','removed','dismissed')),
  decision text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status='pending' and decision is null and reviewed_by is null and reviewed_at is null)
    or (status<>'pending' and decision is not null and length(trim(decision)) between 1 and 2000 and reviewed_by is not null and reviewed_at is not null))
);
create unique index listing_reports_pending on public.listing_reports(reporter_id,listing_id) where status='pending';
create index listing_reports_rate on public.listing_reports(reporter_id,created_at);
create index listing_reports_queue on public.listing_reports(status,created_at,id);
alter table public.listing_reports enable row level security;
create policy reports_read on public.listing_reports for select to authenticated
  using (reporter_id=(select auth.uid()) or (select public.is_admin()));
create policy withdrawal_access on public.listing_reports as restrictive to authenticated
  using ((select public.withdrawal_access_allowed())) with check ((select public.withdrawal_access_allowed()));
create trigger withdrawal_write_guard before insert or update or delete on public.listing_reports
  for each row execute function public.guard_withdrawn_write();
revoke all on public.listing_reports from public,anon,authenticated;
grant select on public.listing_reports to authenticated;

create function public.report_listing(p_listing_id uuid,p_reason text,p_details text) returns uuid
language plpgsql security definer set search_path='' as $$
declare l public.listings; v_id uuid; v_title text;
  v_details text := regexp_replace(p_details,'^\s+|\s+$','','g');
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  perform public.check_withdrawal_access();
  if p_reason is null or p_reason not in ('counterfeit','prohibited','fraud','abuse','other')
    or v_details is null or length(v_details) not between 10 and 2000 then raise exception 'bad report'; end if;
  perform pg_advisory_xact_lock(hashtextextended('report:'||auth.uid()::text,0));
  select * into l from public.listings where id=p_listing_id for share;
  if not found or l.removed_at is not null or l.status not in ('active','reserved','sold') then raise exception 'listing unavailable'; end if;
  if l.seller_id=public.my_seller_id() then raise exception 'own listing'; end if;
  select id into v_id from public.listing_reports where reporter_id=auth.uid() and listing_id=l.id and status='pending';
  if found then return v_id; end if;
  if (select count(*) from public.listing_reports where reporter_id=auth.uid() and created_at>now()-interval '24 hours')>=5
    then raise exception 'report limit'; end if;
  select coalesce((select name from public.products where id=l.product_id),l.title,'판매글') into v_title;
  insert into public.listing_reports(reporter_id,listing_id,listing_title,reason,details)
    values(auth.uid(),l.id,v_title,p_reason,v_details) returning id into v_id;
  return v_id;
end;
$$;

create function public.review_listing_report(p_id uuid,p_action text,p_decision text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.listing_reports; v_removed timestamptz;
  v_decision text := regexp_replace(p_decision,'^\s+|\s+$','','g');
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  perform public.check_withdrawal_access();
  if p_action is null or p_action not in ('remove','dismiss') or v_decision is null or length(v_decision) not between 1 and 2000
    then raise exception 'bad decision'; end if;
  select * into r from public.listing_reports where id=p_id and status='pending' for update;
  if not found then raise exception 'not pending'; end if;
  if p_action='remove' then
    select removed_at into v_removed from public.listings where id=r.listing_id for update;
    if not found then raise exception 'listing unavailable'; end if;
    if v_removed is null then perform public.moderate_listing(r.listing_id,'remove',v_decision); end if;
  end if;
  update public.listing_reports set status=case when p_action='remove' then 'removed' else 'dismissed' end,
    decision=v_decision,reviewed_by=auth.uid(),reviewed_at=now() where id=r.id;
  insert into public.notifications(user_id,title,body) values(r.reporter_id,'판매글 신고 처리',
    r.listing_title || E'\n' || case when p_action='remove' then '판매글 삭제' else '조치 없이 종결' end || E'\n사유: ' || v_decision);
end;
$$;
revoke all on function public.report_listing(uuid,text,text),public.review_listing_report(uuid,text,text) from public,anon;
grant execute on function public.report_listing(uuid,text,text),public.review_listing_report(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
