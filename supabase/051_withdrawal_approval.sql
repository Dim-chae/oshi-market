begin;
alter table public.sellers add column withdrawn_at timestamptz;
alter table public.withdrawal_requests drop constraint withdrawal_requests_status_check;
alter table public.withdrawal_requests add constraint withdrawal_requests_status_check check(status in ('pending','cancelled','processing','completed'));
alter table public.withdrawal_requests add column reviewed_by uuid references auth.users(id),
 add column processing_at timestamptz, add column completed_at timestamptz, add column files_done boolean not null default false;
create unique index one_withdrawing_account on public.withdrawal_requests(user_id) where status in ('processing','completed');
alter table public.withdrawal_requests add constraint withdrawal_processing_check check ((status in ('processing','completed'))=(processing_at is not null)),
 add constraint withdrawal_completed_check check ((status='completed')=(completed_at is not null)),
 add constraint withdrawal_reviewer_check check ((status in ('processing','completed'))=(reviewed_by is not null));
create table public.withdrawal_retained_records (
 request_id uuid primary key references public.withdrawal_requests(id),
 records jsonb not null, photo_urls text[] not null default '{}', created_at timestamptz not null default now()
);
alter table public.withdrawal_retained_records enable row level security;
revoke all on public.withdrawal_retained_records from public,anon,authenticated;
grant select on public.withdrawal_retained_records to service_role;
insert into storage.buckets(id,name,public) values('withdrawal-retained','withdrawal-retained',false);

create function public.withdrawal_access_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.withdrawal_requests where user_id=auth.uid() and status in ('processing','completed'))
$$;
create function public.check_withdrawal_access() returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null then perform pg_advisory_xact_lock_shared(hashtextextended(auth.uid()::text,0)); end if;
 if not public.withdrawal_access_allowed() then raise sqlstate '42501' using message='account withdrawn'; end if;
end;
$$;
-- Fail closed rather than replacing an unknown existing API hook.
do $$ declare hook text; begin
 select split_part(setting,'=',2) into hook from pg_roles,unnest(coalesce(rolconfig,'{}')) setting
 where rolname='authenticator' and setting like 'pgrst.db_pre_request=%';
 if coalesce(hook,'') not in ('','public.check_withdrawal_access') then raise exception 'existing API hook requires integration'; end if;
end $$;
alter role authenticator set pgrst.db_pre_request='public.check_withdrawal_access';
notify pgrst, 'reload config';

create function public.guard_withdrawn_write() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform public.check_withdrawal_access();
 if tg_op='DELETE' then return old; end if;
 return new;
end;
$$;
do $$ declare t record; begin
 for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind='r' and c.relrowsecurity loop
  execute format('create policy withdrawal_access on public.%I as restrictive to authenticated using ((select public.withdrawal_access_allowed())) with check ((select public.withdrawal_access_allowed()))',t.relname);
  execute format('create trigger withdrawal_write_guard before insert or update or delete on public.%I for each row execute function public.guard_withdrawn_write()',t.relname);
 end loop;
end $$;
create trigger withdrawal_storage_write_guard before insert or update or delete on storage.objects for each row execute function public.guard_withdrawn_write();
create policy withdrawal_storage_access on storage.objects as restrictive to authenticated
 using ((select public.withdrawal_access_allowed())) with check ((select public.withdrawal_access_allowed()));
create policy withdrawal_archive_private on storage.objects as restrictive to anon,authenticated
 using (bucket_id<>'withdrawal-retained') with check (bucket_id<>'withdrawal-retained');

create function public.withdrawal_target_blocker(p_user uuid) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from public.admins where user_id=p_user) and (select count(*) from public.admins)<=1 then return 'last_admin'; end if;
 if exists(select 1 from public.orders o left join public.sellers s on s.id=o.seller_id
 where (o.buyer_id=p_user or s.user_id=p_user) and (o.status in ('payment_pending','paid','accepted','shipped','claimed') or o.pg_refund_pending)) then return 'active_orders'; end if;
 if exists(select 1 from public.test_payment_sessions where buyer_id=p_user and state in ('ready','confirming','refunding','review','cancelling')) then return 'pending_payment'; end if;
 if exists(select 1 from public.payment_refunds r join public.orders o on o.id=r.order_id left join public.sellers s on s.id=o.seller_id
 where (o.buyer_id=p_user or s.user_id=p_user) and r.state<>'done') then return 'pending_payment'; end if;
 return null;
end;
$$;
create or replace function public.withdrawal_blocker() returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'login required'; end if;
 perform public.check_withdrawal_access();
 return public.withdrawal_target_blocker(auth.uid());
end;
$$;
-- Serialize account approval with new or changed orders, including orders placed by another buyer.
create function public.guard_withdrawal_order() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(74632,51);
 if exists(select 1 from public.withdrawal_requests r left join public.sellers s on s.user_id=r.user_id
 where r.status in ('processing','completed') and (r.user_id=new.buyer_id or s.id=new.seller_id)) then raise exception 'account withdrawn'; end if;
 return new;
end;
$$;
create trigger withdrawal_order_guard before insert or update on public.orders for each row execute function public.guard_withdrawal_order();

create or replace function public.admin_withdrawals() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin only'; end if;
 perform public.check_withdrawal_access();
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
 select r.id,r.user_id,r.reason,r.created_at,r.status,r.completed_at,s.nickname,
 case when r.user_id=auth.uid() then 'self_approval' else public.withdrawal_target_blocker(r.user_id) end as blocker
 from public.withdrawal_requests r left join public.sellers s on s.user_id=r.user_id
 where r.status in ('pending','processing','completed') order by (r.status='completed'),r.created_at limit 100
 )q),'[]'::jsonb);
end;
$$;

create or replace function public.validate_order_shipping() returns trigger
language plpgsql set search_path = '' as $$
declare
  phone text;
begin
  if TG_OP='UPDATE' and current_user not in ('anon','authenticated') then
    if new.recipient_name='탈퇴한 회원' and new.recipient_phone='' and new.recipient_address='' and new.pickup_store is null
      and exists(select 1 from public.withdrawal_requests r join public.withdrawal_retained_records a on a.request_id=r.id
        where r.user_id=new.buyer_id and r.status in ('pending','processing')) then return new; end if;
  end if;
  if TG_OP = 'UPDATE' then
    if (new.recipient_name, new.recipient_phone, new.recipient_address, new.ship_method, new.pickup_chain, new.pickup_store)
      is not distinct from
      (old.recipient_name, old.recipient_phone, old.recipient_address, old.ship_method, old.pickup_chain, old.pickup_store) then
      return new;
    end if;
  end if;
  new.recipient_name := btrim(new.recipient_name);
  new.recipient_phone := btrim(new.recipient_phone);
  new.recipient_address := btrim(new.recipient_address);
  new.pickup_store := btrim(new.pickup_store);
  if new.recipient_name is null or char_length(new.recipient_name) not between 1 and 50
    or new.recipient_name ~ '[[:cntrl:]]' or new.recipient_name !~ '[[:alpha:]]' then
    raise exception 'invalid recipient name' using errcode = '22023';
  end if;
  phone := translate(new.recipient_phone, ' -', '');
  if new.recipient_phone is null or char_length(new.recipient_phone) > 20 or new.recipient_phone !~ '^[0-9 -]+$'
    or phone !~ '^(010[0-9]{8}|01[16789][0-9]{7,8}|02[0-9]{7,8}|0([3-6][1-5]|70)[0-9]{7,8}|050[0-9]{8,9})$' then
    raise exception 'invalid recipient phone' using errcode = '22023';
  end if;
  new.recipient_phone := phone;
  if new.ship_method = 'normal' then
    if new.recipient_address is null or char_length(new.recipient_address) not between 8 and 200
      or new.recipient_address ~ '[[:cntrl:]]' or new.recipient_address !~ '[가-힣A-Za-z]'
      or new.recipient_address !~ '[0-9]' then
      raise exception 'invalid recipient address' using errcode = '22023';
    end if;
    new.pickup_chain := null;
    new.pickup_store := null;
  elsif new.ship_method = 'half' then
    if new.pickup_chain is null or new.pickup_chain not in ('gs','cu','seven')
      or new.pickup_store is null or char_length(new.pickup_store) not between 2 and 100
      or new.pickup_store ~ '[[:cntrl:]]' or new.pickup_store !~ '[[:alpha:]]' then
      raise exception 'invalid pickup' using errcode = '22023';
    end if;
    new.recipient_address := '';
  else
    raise exception 'invalid shipping method' using errcode = '22023';
  end if;
  return new;
end;
$$;

create function public.withdrawal_operation(p_id uuid,p_actor uuid,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.withdrawal_requests; sid uuid; blocker text;
begin
 if not exists(select 1 from public.admins where user_id=p_actor) then raise exception 'admin only'; end if;
 if exists(select 1 from public.withdrawal_requests where user_id=p_actor and status in ('processing','completed')) then raise exception 'admin unavailable'; end if;
 select * into r from public.withdrawal_requests where id=p_id;
 if not found then raise exception 'not pending'; end if;
 perform pg_advisory_xact_lock(hashtextextended(r.user_id::text,0));
 perform pg_advisory_xact_lock(74632,51);
 if not exists(select 1 from public.admins where user_id=p_actor) then raise exception 'admin only'; end if;
 select * into r from public.withdrawal_requests where id=p_id for update;
 if not found or r.status='cancelled' then raise exception 'not pending'; end if;
 if r.user_id=p_actor then raise exception 'self approval forbidden'; end if;
 select id into sid from public.sellers where user_id=r.user_id for update;
 if p_action='begin' and r.status='pending' then
  blocker:=public.withdrawal_target_blocker(r.user_id);
  if blocker is not null then raise exception '%',blocker; end if;
  insert into public.withdrawal_retained_records(request_id,records,photo_urls)
  select r.id,jsonb_build_object(
   'orders',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,
    'buyer_contact',case when o.buyer_id=r.user_id then jsonb_build_object('name',o.recipient_name,'phone',o.recipient_phone,'address',o.recipient_address,'pickup_store',o.pickup_store) end,
    'seller_bank',case when o.seller_id=sid then o.direct_bank end)) from public.orders o where o.buyer_id=r.user_id or o.seller_id=sid),'[]'::jsonb),
   'claims',coalesce((select jsonb_agg(to_jsonb(c)) from public.claims c join public.orders o on o.id=c.order_id where o.buyer_id=r.user_id),'[]'::jsonb)),
   coalesce((select array_agg(distinct url) from (
    select unnest(l.photos) url from public.listings l where l.seller_id=sid and exists(select 1 from public.order_items i where i.listing_id=l.id)
    union select unnest(c.photos) from public.claims c join public.orders o on o.id=c.order_id where o.buyer_id=r.user_id
   )f),'{}');
  -- Hide public data before external cleanup. Transaction history keeps its identifiers and amounts.
  update public.sellers set withdrawn_at=now(),nickname='탈퇴한 회원',avatar_url=null,bio='',profile_genres='{}',interests='{}' where id=sid;
  update public.listings set removed_at=coalesce(removed_at,now()),status='hidden',photos='{}',memo=null where seller_id=sid;
  delete from public.seller_bank where seller_id=sid;
  delete from public.seller_verifications where seller_id=sid;
  delete from public.notification_preferences where user_id=r.user_id;
  delete from public.notifications where user_id=r.user_id;
  delete from public.wishes where user_id=r.user_id;
  update public.reviews set body=null where buyer_id=r.user_id;
  update public.claims c set detail='',photos='{}',return_tracking=null from public.orders o where o.id=c.order_id and o.buyer_id=r.user_id;
  update public.orders set recipient_name='탈퇴한 회원',recipient_phone='',recipient_address='',pickup_store=null where buyer_id=r.user_id;
  update public.orders set direct_bank=null where seller_id=sid;
  update public.products set photo=null,created_by=null where created_by=r.user_id;
  delete from public.admins where user_id=r.user_id;
  if to_regclass('public.identity_verifications') is not null then execute 'delete from public.identity_verifications where user_id=$1' using r.user_id; end if;
  if to_regclass('public.bank_verifications') is not null then execute 'delete from public.bank_verifications where seller_id=$1' using sid; end if;
  update public.withdrawal_requests set status='processing',reviewed_by=p_actor,processing_at=now() where id=r.id returning * into r;
 elsif p_action='files_done' and r.status='processing' then
  update public.withdrawal_requests set files_done=true where id=r.id returning * into r;
 elsif p_action='finish' and r.status='processing' then
  if not r.files_done or not exists(select 1 from auth.users where id=r.user_id and deleted_at is not null) then raise exception 'cleanup incomplete'; end if;
  if exists(select 1 from auth.sessions where user_id=r.user_id) then raise exception 'sessions remain'; end if;
  update public.withdrawal_requests set reason='' where user_id=r.user_id;
  update public.withdrawal_requests set status='completed',completed_at=now() where id=r.id returning * into r;
 elsif p_action not in ('begin','read','finish','files_done') then raise exception 'invalid action';
 end if;
 return jsonb_build_object('id',r.id,'userId',r.user_id,'state',r.status,'filesDone',r.files_done,
  'retainPhotos',coalesce((select to_jsonb(photo_urls) from public.withdrawal_retained_records where request_id=r.id),'[]'::jsonb));
end;
$$;
revoke all on function public.withdrawal_target_blocker(uuid),public.withdrawal_operation(uuid,uuid,text),public.guard_withdrawn_write(),public.guard_withdrawal_order() from public,anon,authenticated;
grant execute on function public.withdrawal_operation(uuid,uuid,text) to service_role;
revoke all on function public.withdrawal_access_allowed(),public.check_withdrawal_access() from public;
grant execute on function public.withdrawal_access_allowed(),public.check_withdrawal_access() to anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
