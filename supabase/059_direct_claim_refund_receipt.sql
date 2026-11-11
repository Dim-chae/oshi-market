begin;

alter table public.claims drop constraint claims_status_check;
alter table public.claims add constraint claims_status_check check (status in
 ('open','refund_offered','return_requested','returning','disputed','resolved','withdrawn','refund_pending','refund_reported'));
alter table public.claims add column direct_refund_kind text check(direct_refund_kind in ('partial','return'));
alter table public.claims add column refund_reported_at timestamptz;
alter table public.claims add column refund_received_at timestamptz;

create or replace function public.answer_refund(p_order_id uuid,p_accept boolean) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 select * into o from public.orders where id=p_order_id and buyer_id=auth.uid() and status='claimed' for update;
 if not found then raise exception 'cannot answer'; end if;
 if p_accept=true and o.payment_method='direct' and o.test_payment_session_id is null then
   update public.claims set status='refund_pending',direct_refund_kind='partial'
   where order_id=p_order_id and status='refund_offered' and refund_amount>0 and refund_amount<=o.total;
   if not found then raise exception 'cannot answer'; end if;
   perform public.claim_note(p_order_id,true,'부분환불 합의 · 환불 송금 대기');
 elsif p_accept=true and o.test_payment_session_id is not null then
   perform public.request_pg_refund(p_order_id,'claim_partial');
 else
   perform public.answer_refund_simulation(p_order_id,p_accept);
 end if;
end;
$$;

create or replace function public.confirm_return(p_order_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 select * into o from public.orders where id=p_order_id and seller_id=public.my_seller_id() and status='claimed' for update;
 if not found then raise exception 'cannot confirm'; end if;
 if o.payment_method='direct' and o.test_payment_session_id is null then
   update public.claims set status='refund_pending',direct_refund_kind='return',refund_amount=o.total
   where order_id=p_order_id and status='returning';
   if not found then raise exception 'cannot confirm'; end if;
   perform public.claim_note(p_order_id,false,'반품 수령 · 환불 송금 대기');
 elsif o.test_payment_session_id is not null then
   perform public.request_pg_refund(p_order_id,'return');
 else
   perform public.confirm_return_simulation(p_order_id);
 end if;
end;
$$;

create function public.report_direct_claim_refund(p_order_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.orders where id=p_order_id and seller_id=public.my_seller_id()
 and payment_method='direct' and test_payment_session_id is null and status='claimed' for update;
 if not found then raise exception 'cannot report refund'; end if;
 update public.claims set status='refund_reported',refund_reported_at=now()
 where order_id=p_order_id and status='refund_pending' and direct_refund_kind is not null;
 if not found then raise exception 'cannot report refund'; end if;
 perform public.claim_note(p_order_id,false,'환불 송금 알림 · 수령 확인 대기');
end;
$$;

create function public.confirm_direct_claim_refund(p_order_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare c public.claims;
begin
 perform 1 from public.orders where id=p_order_id and buyer_id=auth.uid()
 and payment_method='direct' and test_payment_session_id is null and status='claimed' for update;
 if not found then raise exception 'cannot confirm refund'; end if;
 select * into c from public.claims where order_id=p_order_id and status='refund_reported'
 and direct_refund_kind is not null and refund_reported_at is not null for update;
 if not found then raise exception 'cannot confirm refund'; end if;
 update public.claims set status='resolved',resolved_at=now(),refund_received_at=now() where order_id=p_order_id;
 if c.direct_refund_kind='return' then
   update public.orders set status='returned' where id=p_order_id;
   update public.listings set quantity=quantity+1,status='hidden'
   where id in (select listing_id from public.order_items where order_id=p_order_id);
 else
   update public.orders set status='completed',completed_at=now() where id=p_order_id;
   update public.listings set status='sold' where quantity=0
   and id in (select listing_id from public.order_items where order_id=p_order_id);
 end if;
 perform public.claim_note(p_order_id,true,'환불 수령 확인 · 클레임 종료');
end;
$$;

revoke all on function public.answer_refund(uuid,boolean),public.confirm_return(uuid),
 public.report_direct_claim_refund(uuid),public.confirm_direct_claim_refund(uuid) from public,anon;
grant execute on function public.answer_refund(uuid,boolean),public.confirm_return(uuid),
 public.report_direct_claim_refund(uuid),public.confirm_direct_claim_refund(uuid) to authenticated;

commit;
