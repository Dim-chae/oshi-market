begin;
create table public.trader_reports (
 id uuid primary key default gen_random_uuid(), reporter_id uuid not null references auth.users,
 target_user_id uuid not null references auth.users, target_seller_id uuid not null references public.sellers,
 order_id uuid references public.orders, reason text not null check(reason in ('fraud','non_delivery','abuse','other')),
 details text not null check(length(trim(details)) between 10 and 2000),
 bank_hashes text[] not null default '{}', bank_labels text[] not null default '{}',
 status text not null default 'pending' check(status in ('pending','maintained','released')),
 decision text, reviewed_by uuid references auth.users, reviewed_at timestamptz, created_at timestamptz not null default now()
);
create unique index trader_reports_pending on public.trader_reports(reporter_id,target_user_id) where status in ('pending','maintained');
create index trader_reports_target on public.trader_reports(target_user_id,status);
create table public.trader_report_reviews (
 id bigint generated always as identity primary key, report_id uuid not null references public.trader_reports,
 action text not null check(action in ('maintain','release')), decision text not null,
 reviewed_by uuid not null references auth.users, created_at timestamptz not null default now()
);
alter table public.trader_reports enable row level security;
alter table public.trader_report_reviews enable row level security;
revoke all on public.trader_reports,public.trader_report_reviews from public,anon,authenticated;
grant select on public.trader_reports,public.trader_report_reviews to authenticated;
create policy trader_reports_admin on public.trader_reports for select to authenticated using ((select public.is_admin()));
create policy trader_reviews_admin on public.trader_report_reviews for select to authenticated using ((select public.is_admin()));
create policy withdrawal_access on public.trader_reports as restrictive to authenticated using ((select public.withdrawal_access_allowed()));
create policy withdrawal_access on public.trader_report_reviews as restrictive to authenticated using ((select public.withdrawal_access_allowed()));

-- Bank names are free text. Match normalized account digits across banks to prevent spelling-based evasion.
create function public.trade_bank_hash(p_account text) returns text language sql immutable set search_path='' as $$
 select case when length(regexp_replace(p_account,'[^0-9]','','g'))>0 then
 encode(sha256(convert_to(regexp_replace(p_account,'[^0-9]','','g'),'utf8')),'hex') end;
$$;
create function public.trade_user_frozen(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.trader_reports r where r.status in ('pending','maintained') and
 (r.target_user_id=p_user or exists(select 1 from public.seller_bank b join public.sellers s on s.id=b.seller_id
 where s.user_id=p_user and public.trade_bank_hash(b.account)=any(r.bank_hashes))));
$$;
revoke all on function public.trade_bank_hash(text),public.trade_user_frozen(uuid) from public,anon,authenticated;

create function public.report_trader(p_seller_id uuid,p_reason text,p_details text,p_order_id uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare target uuid; o public.orders; rid uuid; hashes text[]; labels text[];
begin
 if auth.uid() is null then raise exception 'login required'; end if;
 perform public.check_withdrawal_access();
 if p_reason is null or p_reason not in ('fraud','non_delivery','abuse','other') or p_details is null or length(trim(p_details)) not between 10 and 2000 then raise exception 'invalid report'; end if;
 perform pg_advisory_xact_lock(74632,63);
 select user_id into target from public.sellers where id=p_seller_id;
 if target is null or target=auth.uid() then raise exception 'invalid target'; end if;
 if p_order_id is not null then
  select * into o from public.orders where id=p_order_id;
  if not found or not ((o.buyer_id=auth.uid() and exists(select 1 from public.sellers where id=o.seller_id and user_id=target)) or
   (o.buyer_id=target and exists(select 1 from public.sellers where id=o.seller_id and user_id=auth.uid()))) then raise exception 'order party required'; end if;
 end if;
 select id into rid from public.trader_reports where reporter_id=auth.uid() and target_user_id=target and status in ('pending','maintained');
 if found then return rid; end if;
 if (select count(*) from public.trader_reports where reporter_id=auth.uid() and created_at>now()-interval '24 hours')>=5 then raise exception 'report limit'; end if;
 select coalesce(array_agg(distinct public.trade_bank_hash(account)) filter(where public.trade_bank_hash(account) is not null),'{}'),
 coalesce(array_agg(distinct bank||' · 끝 '||right(regexp_replace(account,'[^0-9]','','g'),4)) filter(where public.trade_bank_hash(account) is not null),'{}') into hashes,labels
 from (select bank,account from public.seller_bank where seller_id=p_seller_id
 union all select o.direct_bank->>'bank',o.direct_bank->>'account' where o.seller_id=p_seller_id) b;
 insert into public.trader_reports(reporter_id,target_user_id,target_seller_id,order_id,reason,details,bank_hashes,bank_labels)
 values(auth.uid(),target,p_seller_id,p_order_id,p_reason,trim(p_details),hashes,labels) returning id into rid;
 insert into public.notifications(user_id,title,body) values(target,'거래 일시 정지','신고 검토 중 · 신규 주문·판매 제한 · 기존 주문 처리 유지');
 return rid;
end; $$;
create function public.review_trader_report(p_id uuid,p_action text,p_decision text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.trader_reports;
begin
 if not public.is_admin() then raise exception 'admin only'; end if;
 perform public.check_withdrawal_access();
 if p_action is null or p_action not in ('maintain','release') or p_decision is null or length(trim(p_decision)) not between 1 and 2000 then raise exception 'decision required'; end if;
 perform pg_advisory_xact_lock(74632,63);
 select * into r from public.trader_reports where id=p_id and status in ('pending','maintained') for update;
 if not found then raise exception 'not active'; end if;
 update public.trader_reports set status=case when p_action='release' then 'released' else 'maintained' end,
 decision=trim(p_decision),reviewed_by=auth.uid(),reviewed_at=now() where id=p_id;
 insert into public.trader_report_reviews(report_id,action,decision,reviewed_by) values(p_id,p_action,trim(p_decision),auth.uid());
 insert into public.notifications(user_id,title,body) values(r.target_user_id,'거래 신고 검토',case when p_action='release' then '해당 신고 정지 해제' else '거래 정지 유지' end||E'\n'||trim(p_decision));
 insert into public.notifications(user_id,title,body) values(r.reporter_id,'거래 신고 처리',case when p_action='release' then '해당 신고 정지 해제' else '거래 정지 유지' end||E'\n'||trim(p_decision));
end; $$;

create function public.seller_trade_suspended(p_seller_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select public.trade_user_frozen(user_id) from public.sellers where id=p_seller_id),false);
$$;
create function public.order_trade_suspended(p_order_id uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
declare o public.orders; seller_user uuid;
begin
 perform public.check_withdrawal_access();
 select * into o from public.orders where id=p_order_id;
 select user_id into seller_user from public.sellers where id=o.seller_id;
 if auth.uid() is null or (auth.uid()<>o.buyer_id and auth.uid() is distinct from seller_user) or o.id is null then raise exception 'order party required'; end if;
 return public.trade_user_frozen(o.buyer_id) or public.trade_user_frozen(seller_user) or exists(select 1 from public.trader_reports where status in ('pending','maintained') and public.trade_bank_hash(o.direct_bank->>'account')=any(bank_hashes));
end; $$;
create function public.guard_trade_suspension() returns trigger language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
 perform pg_advisory_xact_lock(74632,63);
 select user_id into uid from public.sellers where id=new.seller_id;
 if public.trade_user_frozen(uid) then raise exception 'trade suspended'; end if;
 if tg_table_name='orders' then
  if public.trade_user_frozen(new.buyer_id) then raise exception 'trade suspended'; end if;
 elsif tg_table_name='seller_bank' then
  if exists(select 1 from public.trader_reports where status in ('pending','maintained') and public.trade_bank_hash(new.account)=any(bank_hashes)) then raise exception 'bank suspended'; end if;
 end if;
 return new;
end; $$;
revoke all on function public.guard_trade_suspension() from public,anon,authenticated;
create trigger trade_suspension_order before insert on public.orders for each row execute function public.guard_trade_suspension();
create trigger trade_suspension_listing before insert on public.listings for each row execute function public.guard_trade_suspension();
create trigger trade_suspension_bank before insert or update on public.seller_bank for each row execute function public.guard_trade_suspension();
revoke all on function public.report_trader(uuid,text,text,uuid),public.review_trader_report(uuid,text,text),public.order_trade_suspended(uuid) from public,anon;
grant execute on function public.report_trader(uuid,text,text,uuid),public.review_trader_report(uuid,text,text),public.order_trade_suspended(uuid) to authenticated;
revoke all on function public.seller_trade_suspended(uuid) from public;
grant execute on function public.seller_trade_suspended(uuid) to anon,authenticated;
notify pgrst,'reload schema';
commit;
