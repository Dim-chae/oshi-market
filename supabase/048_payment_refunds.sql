begin;
alter table public.test_payment_sessions drop constraint test_payment_sessions_state_check;
alter table public.test_payment_sessions add constraint test_payment_sessions_state_check
 check(state in ('ready','confirming','confirmed','refunding','review','cancelling','cancelled'));
alter table public.orders add column pg_refund_pending boolean not null default false,
 add column pg_refunded integer not null default 0 check(pg_refunded>=0);
create table public.payment_refunds(
 id uuid primary key default gen_random_uuid(),
 session_id uuid not null references public.test_payment_sessions,
 order_id uuid not null references public.orders,
 kind text not null check(kind in ('buyer_cancel','seller_decline','expiry','claim_partial','return')),
 amount integer not null check(amount>0),
 state text not null default 'queued' check(state in ('queued','processing','done')),
 operation_key uuid not null default gen_random_uuid(), balance_before integer,
 transaction_key text unique, created_at timestamptz not null default now(), checked_at timestamptz, completed_at timestamptz,
 unique(order_id,kind)
);
create unique index payment_refund_one_active on public.payment_refunds(session_id) where state='processing';
alter table public.payment_refunds enable row level security;
revoke all on public.payment_refunds from public,anon,authenticated;
grant select on public.payment_refunds to service_role;

create function public.enqueue_pg_refund(p_order uuid,p_kind text) returns uuid
language plpgsql security definer set search_path='' as $$
declare o public.orders; s public.test_payment_sessions; rid uuid; amount integer;
begin
 select * into o from public.orders where id=p_order;
 select * into s from public.test_payment_sessions where id=o.test_payment_session_id for update;
 if not found or s.state not in ('confirmed','refunding') then raise exception 'payment unavailable'; end if;
 select * into o from public.orders where id=p_order for update;
 select id into rid from public.payment_refunds where order_id=p_order and kind=p_kind;
 if found then return rid; end if;
 if o.pg_refund_pending then raise exception 'refund pending'; end if;
 if p_kind in ('buyer_cancel','seller_decline','expiry') then
   if o.status not in ('paid','accepted') then raise exception 'cannot cancel'; end if;
   amount:=o.total-o.pg_refunded;
 elsif p_kind='claim_partial' then
   if o.status<>'claimed' then raise exception 'cannot refund'; end if;
   select refund_amount into amount from public.claims where order_id=p_order and status='refund_offered' for update;
 elsif p_kind='return' then
   if o.status<>'claimed' or not exists(select 1 from public.claims where order_id=p_order and status='returning') then raise exception 'cannot return'; end if;
   amount:=o.total-o.pg_refunded;
 else raise exception 'invalid kind'; end if;
 if amount is null or amount<=0 or amount>o.total-o.pg_refunded then raise exception 'invalid refund'; end if;
 insert into public.payment_refunds(session_id,order_id,kind,amount) values(s.id,o.id,p_kind,amount) returning id into rid;
 update public.orders set pg_refund_pending=true where id=o.id;
 return rid;
end;
$$;
revoke all on function public.enqueue_pg_refund(uuid,text) from public,anon,authenticated;

create function public.request_pg_refund(p_order_id uuid,p_kind text) returns uuid
language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 select * into o from public.orders where id=p_order_id;
 if auth.uid() is null or not (
   (p_kind in ('buyer_cancel','claim_partial') and o.buyer_id=auth.uid()) or
   (p_kind in ('seller_decline','return') and o.seller_id=public.my_seller_id()))
 then raise exception 'refund forbidden'; end if;
 return public.enqueue_pg_refund(p_order_id,p_kind);
end;
$$;
revoke all on function public.request_pg_refund(uuid,text) from public,anon;
grant execute on function public.request_pg_refund(uuid,text) to authenticated;

create function public.guard_pg_refund_session() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.state in ('cancelling','cancelled') and exists(select 1 from public.payment_refunds where session_id=new.id and state<>'done')
 then raise exception 'refund pending'; end if;
 return new;
end;
$$;
create trigger guard_pg_refund_session before update on public.test_payment_sessions
 for each row execute function public.guard_pg_refund_session();
revoke all on function public.guard_pg_refund_session() from public,anon,authenticated;

create or replace function public.guard_test_payment_order() returns trigger
language plpgsql security definer set search_path='' as $$
declare s public.test_payment_sessions;
begin
 if old.test_payment_session_id is null then return new; end if;
 select * into s from public.test_payment_sessions where id=old.test_payment_session_id for update;
 if new.test_payment_session_id is distinct from old.test_payment_session_id or new.total<>old.total or new.payment_method<>old.payment_method then raise exception 'payment immutable'; end if;
 if old.pg_refund_pending and new.status<>old.status and new.pg_refund_pending then raise exception 'refund pending'; end if;
 if new.status=old.status then return new; end if;
 if new.status in ('cancelled','declined','expired','returned','completed') and old.pg_refund_pending and not new.pg_refund_pending
   and exists(select 1 from public.payment_refunds where order_id=new.id and state='done') then return new; end if;
 if old.status='payment_pending' and new.status='paid' and s.state='confirmed' then return new; end if;
 if new.status='cancelled' and s.state='cancelled' then return new; end if;
 if s.state not in ('confirmed','refunding') or new.status in ('paid','declined','cancelled','expired','returned') then raise exception 'payment reconciliation required'; end if;
 return new;
end;
$$;

create function public.guard_pending_claim_refund() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.orders where id=new.order_id and pg_refund_pending)
 then raise exception 'refund pending'; end if;
 return new;
end;
$$;
create trigger guard_pending_claim_refund before update on public.claims
 for each row execute function public.guard_pending_claim_refund();
revoke all on function public.guard_pending_claim_refund() from public,anon,authenticated;

create function public.pg_refund_operation(p_id uuid,p_action text,p_transaction text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.payment_refunds; s public.test_payment_sessions; o public.orders; balance integer;
begin
 select * into r from public.payment_refunds where id=p_id;
 if not found then raise exception 'refund unavailable'; end if;
 select * into s from public.test_payment_sessions where id=r.session_id for update;
 select * into r from public.payment_refunds where id=p_id for update;
 if p_action='claim' and r.state='queued' then
   if s.state<>'confirmed' then raise exception 'payment busy'; end if;
   balance:=s.amount-coalesce((select sum(amount) from public.payment_refunds where session_id=s.id and state='done'),0);
   if r.amount>balance then raise exception 'refund exceeds balance'; end if;
   update public.test_payment_sessions set state='refunding' where id=s.id;
   update public.payment_refunds set state='processing',balance_before=balance where id=p_id;
 elsif p_action='finish' and r.state='processing' then
   if p_transaction is null or length(p_transaction) not between 1 and 200 then raise exception 'PG evidence required'; end if;
   select * into o from public.orders where id=r.order_id for update;
   update public.payment_refunds set state='done',transaction_key=p_transaction,completed_at=now() where id=p_id;
   update public.orders set pg_refund_pending=false,pg_refunded=pg_refunded+r.amount,
     status=case r.kind when 'claim_partial' then 'completed' when 'return' then 'returned'
       when 'seller_decline' then 'declined' when 'expiry' then 'expired' else 'cancelled' end,
     completed_at=case when r.kind='claim_partial' then now() else completed_at end where id=o.id;
   if r.kind in ('claim_partial','return') then
     update public.claims set status='resolved',resolved_at=now() where order_id=o.id;
   end if;
   if r.kind='claim_partial' then
     update public.listings l set status='sold' where quantity=0 and status='reserved'
       and id in(select listing_id from public.order_items where order_id=o.id)
       and not exists(select 1 from public.order_items i join public.orders active on active.id=i.order_id
         where i.listing_id=l.id and active.status in ('payment_pending','paid','accepted','shipped','claimed'));
   end if;
   if r.kind<>'claim_partial' then
     perform public.restore_order_stock(array[o.id]);
     if r.kind in ('return','seller_decline') then
       update public.listings set status='hidden' where id in(select listing_id from public.order_items where order_id=o.id);
     end if;
   end if;
   update public.test_payment_sessions set state=case when
     (select coalesce(sum(amount),0) from public.payment_refunds where session_id=s.id and state='done')=s.amount
     then 'cancelled' else 'confirmed' end where id=s.id;
   perform public.claim_note(o.id,true,'PG 테스트 환불 확인');
   perform public.claim_note(o.id,false,'PG 테스트 환불 확인');
 elsif p_action not in ('read','claim','finish') then raise exception 'invalid operation'; end if;
 update public.payment_refunds set checked_at=now() where id=p_id;
 select * into r from public.payment_refunds where id=p_id;
 return jsonb_build_object('id',r.id,'sessionId',s.id,'paymentKey',s.payment_key,'paymentAmount',s.amount,
   'amount',r.amount,'state',r.state,'operationKey',r.operation_key,'balanceBefore',r.balance_before);
end;
$$;
revoke all on function public.pg_refund_operation(uuid,text,text) from public,anon,authenticated;
grant execute on function public.pg_refund_operation(uuid,text,text) to service_role;

alter function public.respond_order(uuid,boolean) rename to respond_order_simulation;
revoke all on function public.respond_order_simulation(uuid,boolean) from public,anon,authenticated;
create function public.respond_order(p_order_id uuid,p_accept boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_accept=false and exists(select 1 from public.orders where id=p_order_id and test_payment_session_id is not null) then
  perform public.request_pg_refund(p_order_id,'seller_decline');
 else perform public.respond_order_simulation(p_order_id,p_accept); end if;
end;
$$;
alter function public.answer_refund(uuid,boolean) rename to answer_refund_simulation;
revoke all on function public.answer_refund_simulation(uuid,boolean) from public,anon,authenticated;
create function public.answer_refund(p_order_id uuid,p_accept boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_accept=true and exists(select 1 from public.orders where id=p_order_id and test_payment_session_id is not null) then
  perform public.request_pg_refund(p_order_id,'claim_partial');
 else perform public.answer_refund_simulation(p_order_id,p_accept); end if;
end;
$$;
alter function public.confirm_return(uuid) rename to confirm_return_simulation;
revoke all on function public.confirm_return_simulation(uuid) from public,anon,authenticated;
create function public.confirm_return(p_order_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.orders where id=p_order_id and test_payment_session_id is not null) then
  perform public.request_pg_refund(p_order_id,'return');
 else perform public.confirm_return_simulation(p_order_id); end if;
end;
$$;
revoke all on function public.respond_order(uuid,boolean),public.answer_refund(uuid,boolean),public.confirm_return(uuid) from public,anon;
grant execute on function public.respond_order(uuid,boolean),public.answer_refund(uuid,boolean),public.confirm_return(uuid) to authenticated;

-- Payout is blocked until the external merchant/seller contract and allocation policy are verified.
create table public.settlement_queue(
 order_id uuid primary key references public.orders,
 state text not null default 'blocked_contract' check(state in ('blocked_contract','held')),
 created_at timestamptz not null default now()
);
alter table public.settlement_queue enable row level security;
revoke all on public.settlement_queue from public,anon,authenticated;
grant select on public.settlement_queue to service_role;
create function public.queue_pg_settlement() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.test_payment_session_id is not null and new.status='completed' and not new.pg_refund_pending then
  insert into public.settlement_queue(order_id) values(new.id) on conflict do nothing;
 end if;
 return new;
end;
$$;
create trigger queue_pg_settlement after update on public.orders for each row execute function public.queue_pg_settlement();
revoke all on function public.queue_pg_settlement() from public,anon,authenticated;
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
 -- Queue each expired seller order independently, including mixed accepted carts.
 for s in select id from public.orders where test_payment_session_id is not null and status='paid'
   and accept_by<now() and not pg_refund_pending loop
   perform public.enqueue_pg_refund(s.id,'expiry');
 end loop;
 return coalesce(cardinality(ids),0);
end;
$$;


create table public.payment_webhook_receipts(
 event_hash text primary key check(event_hash ~ '^[0-9a-f]{64}$'),
 session_id uuid not null references public.test_payment_sessions,
 lease_until timestamptz not null default now()+interval '1 minute',
 completed_at timestamptz
);
alter table public.payment_webhook_receipts enable row level security;
revoke all on public.payment_webhook_receipts from public,anon,authenticated;
create function public.payment_webhook_receipt(p_hash text,p_session uuid,p_finish boolean default false)
returns text language plpgsql security definer set search_path='' as $$
declare r public.payment_webhook_receipts; inserted boolean;
begin
 insert into public.payment_webhook_receipts(event_hash,session_id) values(p_hash,p_session) on conflict do nothing;
 inserted:=found;
 select * into r from public.payment_webhook_receipts where event_hash=p_hash for update;
 if r.session_id<>p_session then raise exception 'event mismatch'; end if;
 if p_finish then
  update public.payment_webhook_receipts set completed_at=now() where event_hash=p_hash;
  return 'done';
 end if;
 if r.completed_at is not null then return 'done'; end if;
 if not inserted and r.lease_until>now() then return 'busy'; end if;
 update public.payment_webhook_receipts set lease_until=now()+interval '1 minute' where event_hash=p_hash;
 return 'claimed';
end;
$$;
revoke all on function public.payment_webhook_receipt(text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.payment_webhook_receipt(text,uuid,boolean) to service_role;
create function public.hold_pg_payment(p_id uuid,p_balance integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare s public.test_payment_sessions; expected integer;
begin
 select * into s from public.test_payment_sessions where id=p_id for update;
 if not found or s.state<>'confirmed' or exists(select 1 from public.payment_refunds where session_id=p_id and state<>'done') then return false; end if;
 expected:=s.amount-coalesce((select sum(amount) from public.payment_refunds where session_id=p_id and state='done'),0);
 -- Older, higher balances cannot reverse a newer verified cancellation.
 if p_balance<0 or p_balance>=expected then return false; end if;
 update public.test_payment_sessions set state='review' where id=p_id;
 update public.settlement_queue set state='held' where order_id in(select id from public.orders where test_payment_session_id=p_id);
 return true;
end;
$$;
revoke all on function public.hold_pg_payment(uuid,integer) from public,anon,authenticated;
grant execute on function public.hold_pg_payment(uuid,integer) to service_role;


create or replace function public.complete_order(p_order_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.orders set status='completed',completed_at=now()
  where id=p_order_id and buyer_id=auth.uid() and status='shipped';
 if not found then raise exception 'cannot complete'; end if;
 update public.listings l set status='sold' where quantity=0 and status='reserved'
  and id in(select listing_id from public.order_items where order_id=p_order_id)
  and not exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id
    where i.listing_id=l.id and o.status in ('payment_pending','paid','accepted','shipped','claimed'));
end;
$$;
revoke all on function public.complete_order(uuid) from public,anon;
grant execute on function public.complete_order(uuid) to authenticated;

commit;
