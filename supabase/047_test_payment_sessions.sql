begin;
create table public.test_payment_sessions (
 id uuid primary key default gen_random_uuid(), buyer_id uuid not null references auth.users,
 request_id uuid not null, request_body jsonb not null,
 amount integer not null check(amount>0),
 state text not null default 'ready' check(state in ('ready','confirming','confirmed','cancelling','cancelled')),
 payment_key text unique, confirm_key uuid not null default gen_random_uuid(), cancel_key uuid not null default gen_random_uuid(),
 checked_at timestamptz,
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '15 minutes',
 unique(buyer_id,request_id)
);
alter table public.test_payment_sessions enable row level security;
revoke all on public.test_payment_sessions from anon,authenticated;
alter table public.orders add column test_payment_session_id uuid references public.test_payment_sessions;
alter table public.orders drop constraint orders_status_check;
alter table public.orders add constraint orders_status_check check(status in
 ('payment_pending','paid','accepted','shipped','completed','declined','cancelled','expired','claimed','returned'));

create function public.begin_test_payment(p_request_id uuid,p_groups jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare sid uuid; saved jsonb; g jsonb; oid uuid; ids uuid[]; total_amount bigint:=0;
begin
 if auth.uid() is null or p_request_id is null or jsonb_typeof(p_groups)<>'array'
   or jsonb_array_length(p_groups) not between 1 and 20 then raise exception 'invalid payment request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,46));
 select id,request_body into sid,saved from public.test_payment_sessions where buyer_id=auth.uid() and request_id=p_request_id;
 if found then
   if saved<>p_groups then raise exception 'request changed'; end if;
   return sid;
 end if;
 -- Lock the complete cart in stable order before the existing pricing/reservation function.
 perform 1 from public.listings where id in
   (select jsonb_array_elements_text(x->'p_listing_ids')::uuid from jsonb_array_elements(p_groups) x)
   order by id for update;
 insert into public.test_payment_sessions(buyer_id,request_id,request_body,amount)
 values(auth.uid(),p_request_id,p_groups,1) returning id into sid;
 for g in select * from jsonb_array_elements(p_groups) loop
   select array_agg(v::uuid) into ids from jsonb_array_elements_text(g->'p_listing_ids') v;
   if cardinality(ids)>100 then raise exception 'too many items'; end if;
   oid:=public.place_order((g->>'p_seller_id')::uuid,ids,g->>'p_ship_method','safe',g->>'p_name',
     g->>'p_phone',g->>'p_address',g->>'p_pickup_chain',g->>'p_pickup_store');
   update public.orders set test_payment_session_id=sid,status='payment_pending' where id=oid;
   delete from public.notifications where order_id=oid and title='새 주문';
   total_amount:=total_amount+(select total from public.orders where id=oid);
 end loop;
 update public.test_payment_sessions set amount=total_amount::integer where id=sid;
 return sid;
end;
$$;
revoke all on function public.begin_test_payment(uuid,jsonb) from public,anon;
grant execute on function public.begin_test_payment(uuid,jsonb) to authenticated;

-- Existing order functions cannot bypass PG approval or pretend a refund completed.
create function public.guard_test_payment_order() returns trigger
language plpgsql security definer set search_path='' as $$
declare s public.test_payment_sessions;
begin
 if old.test_payment_session_id is null then return new; end if;
 select * into s from public.test_payment_sessions where id=old.test_payment_session_id for update;
 if new.test_payment_session_id is distinct from old.test_payment_session_id or new.total<>old.total
   or new.payment_method<>old.payment_method then raise exception 'payment immutable'; end if;
 if new.status=old.status then return new; end if;
 if new.status='claimed' then raise exception 'test PG claims unavailable'; end if;
 if old.status='payment_pending' and new.status='paid' and s.state='confirmed' then return new; end if;
 if new.status='cancelled' and s.state='cancelled' then return new; end if;
 if s.state<>'confirmed' or new.status in ('paid','declined','cancelled','expired','returned') then
   raise exception 'payment reconciliation required';
 end if;
 return new;
end;
$$;
create trigger guard_test_payment_order before update on public.orders
for each row execute function public.guard_test_payment_order();
revoke all on function public.guard_test_payment_order() from public,anon,authenticated;

-- Only the authenticated server's service client can read keys or apply PG evidence.
create function public.test_payment_operation(p_id uuid,p_buyer uuid,p_action text,p_key text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.test_payment_sessions; ids uuid[];
begin
 select * into s from public.test_payment_sessions where id=p_id and buyer_id=p_buyer for update;
 if not found then raise exception 'payment unavailable'; end if;
 if p_action='confirm' then
   if p_key is null or p_key in ('.','..') or length(p_key) not between 1 and 200 or p_key~'[[:space:][:cntrl:]]' then raise exception 'invalid payment key'; end if;
   if s.payment_key is not null and s.payment_key<>p_key then raise exception 'payment key changed'; end if;
   if s.state='ready' and s.expires_at>now() then
     update public.test_payment_sessions set state='confirming',payment_key=p_key where id=p_id;
   elsif s.state not in ('confirming','confirmed') then raise exception 'cannot confirm'; end if;
 elsif p_action='confirmed' then
   if s.state not in ('confirming','confirmed') then raise exception 'cannot finalize'; end if;
   update public.test_payment_sessions set state='confirmed' where id=p_id;
   if s.state='confirming' then
     update public.orders set status='paid',accept_by=now()+interval '24 hours'
       where test_payment_session_id=p_id and status='payment_pending';
     insert into public.notifications(user_id,order_id,title,body)
       select seller.user_id,o.id,'새 주문',min(i.title)
       from public.orders o join public.sellers seller on seller.id=o.seller_id
       join public.order_items i on i.order_id=o.id
       where o.test_payment_session_id=p_id and seller.user_id is not null
       group by seller.user_id,o.id;
   end if;
 elsif p_action='cancel' then
   perform 1 from public.orders where test_payment_session_id=p_id order by id for update;
   if exists(select 1 from public.orders where test_payment_session_id=p_id and status not in ('payment_pending','paid','accepted','cancelled'))
      then raise exception 'cannot cancel shipped payment'; end if;
   if s.state='ready' then
     update public.test_payment_sessions set state='cancelled' where id=p_id;
   elsif s.state='confirmed' then
     update public.test_payment_sessions set state='cancelling' where id=p_id;
   elsif s.state not in ('cancelling','cancelled') then raise exception 'reconcile approval first'; end if;
 elsif p_action='failed' then
   if s.state<>'confirming' then raise exception 'cannot release payment'; end if;
   update public.test_payment_sessions set state='cancelled' where id=p_id;
 elsif p_action='cancelled' then
   if s.state<>'cancelling' then raise exception 'cannot finalize cancellation'; end if;
   update public.test_payment_sessions set state='cancelled' where id=p_id;
 elsif p_action<>'read' then raise exception 'invalid operation';
 end if;
 update public.test_payment_sessions set checked_at=now() where id=p_id;
 select * into s from public.test_payment_sessions where id=p_id;
 if s.state='cancelled' then
   with gone as (update public.orders set status='cancelled' where test_payment_session_id=p_id
     and status in ('payment_pending','paid','accepted') returning id)
   select array_agg(id) into ids from gone;
   if ids is not null then perform public.restore_order_stock(ids); end if;
 end if;
 return jsonb_build_object('id',s.id,'state',s.state,'amount',s.amount,'paymentKey',s.payment_key,
  'confirmKey',s.confirm_key,'cancelKey',s.cancel_key,'expiresAt',s.expires_at);
end;
$$;
revoke all on function public.test_payment_operation(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.test_payment_operation(uuid,uuid,text,text) to service_role;
-- Hide unapproved checkout reservations from sellers while retaining buyer recovery.
create policy "test payment pending buyer only" on public.orders as restrictive for select to authenticated
 using(status<>'payment_pending' or buyer_id=auth.uid());

create or replace function public.expire_orders() returns integer
language plpgsql security definer set search_path='' as $$
declare ids uuid[]; s record;
begin
 with gone as (
  update public.orders set status='expired' where test_payment_session_id is null and
   ((status='paid' and accept_by<now()) or
    (status='accepted' and payment_method='direct' and direct_payment_status='awaiting_payment' and direct_payment_due_at<now()))
   returning id
 ) select array_agg(id) into ids from gone;
 if ids is not null then perform public.restore_order_stock(ids); end if;
 -- Only never-submitted sessions can expire without a PG lookup.
 for s in select id,buyer_id from public.test_payment_sessions where state='ready' and expires_at<now() for update skip locked loop
   perform public.test_payment_operation(s.id,s.buyer_id,'cancel');
 end loop;
 -- Retain stock until the worker confirms PG cancellation.
 update public.test_payment_sessions ps set state='cancelling' where state='confirmed'
  and exists(select 1 from public.orders o where o.test_payment_session_id=ps.id and o.status='paid' and o.accept_by<now())
  and not exists(select 1 from public.orders o where o.test_payment_session_id=ps.id and o.status not in ('paid','payment_pending'));
 return coalesce(cardinality(ids),0);
end;
$$;
revoke all on function public.expire_orders() from public,anon,authenticated;
grant execute on function public.expire_orders() to service_role;
grant select on public.test_payment_sessions to service_role;
commit;
