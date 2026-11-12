begin;
alter table public.orders add column depositor_name text check (depositor_name is null or (length(depositor_name) between 1 and 40 and depositor_name !~ '[[:cntrl:]]'));
alter table public.orders add column depositor_reason text check (depositor_reason in ('family','proxy','name_format','other'));
alter table public.orders add column depositor_reason_detail text check (depositor_reason_detail is null or (length(depositor_reason_detail) between 1 and 100 and depositor_reason_detail !~ '[[:cntrl:]]'));
-- Retire the old overload, including its authenticated grant.
drop function public.report_direct_payment(uuid);
create function public.report_direct_payment(p_order_id uuid,p_depositor_name text,p_depositor_reason text default null,p_depositor_reason_detail text default null) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
 if p_depositor_name is null or length(trim(p_depositor_name)) not between 1 and 40 or p_depositor_name ~ '[[:cntrl:]]' then raise exception 'depositor name required'; end if;
 select * into o from public.orders where id=p_order_id and buyer_id=auth.uid() and payment_method='direct' and status='accepted'
 and direct_payment_status='awaiting_payment' and direct_payment_due_at>now() for update;
 if not found then raise exception 'cannot report payment'; end if;
 if trim(p_depositor_name) is distinct from trim(o.recipient_name) and
   (p_depositor_reason is null or p_depositor_reason not in ('family','proxy','name_format','other')) then raise exception 'depositor reason required'; end if;
 if trim(p_depositor_name) is distinct from trim(o.recipient_name) and p_depositor_reason='other' and
 (coalesce(length(trim(p_depositor_reason_detail)),0) not between 1 and 100 or p_depositor_reason_detail ~ '[[:cntrl:]]') then raise exception 'depositor reason detail required'; end if;
 update public.orders set depositor_name=trim(p_depositor_name),
 depositor_reason=case when trim(p_depositor_name) is distinct from trim(o.recipient_name) then p_depositor_reason end,
 depositor_reason_detail=case when trim(p_depositor_name) is distinct from trim(o.recipient_name) and p_depositor_reason='other' then trim(p_depositor_reason_detail) end,
 direct_payment_status='payment_reported',direct_payment_reported_at=now() where id=p_order_id;
end; $$;
revoke all on function public.report_direct_payment(uuid,text,text,text) from public,anon;
grant execute on function public.report_direct_payment(uuid,text,text,text) to authenticated;
create or replace function public.notify_order() returns trigger
language plpgsql security definer set search_path='' as $$
declare seller_user uuid; item text; title text;
begin
  select user_id into seller_user from public.sellers where id=new.seller_id;
  select min(i.title) into item from public.order_items i where order_id=new.id;
  if new.status is distinct from old.status then
    if new.status='accepted' then
      title:=case when new.payment_method='direct' then '주문 수락 · 입금 대기' else '주문 수락' end;
      insert into public.notifications(user_id,order_id,title,body) values(new.buyer_id,new.id,title,item);
    elsif new.status='shipped' and old.status='accepted' then
      insert into public.notifications(user_id,order_id,title,body) values(new.buyer_id,new.id,'발송 시작',item);
    elsif new.status='completed' and old.status='shipped' and seller_user is not null then
      insert into public.notifications(user_id,order_id,title,body) values(seller_user,new.id,'구매확정',item);
    elsif new.status='declined' then
      insert into public.notifications(user_id,order_id,title,body) values(new.buyer_id,new.id,
        case when new.payment_method='direct' then '판매자 취소' else '판매자 취소 (환불)' end,item);
    elsif new.status='cancelled' then
      if auth.uid()=seller_user then
        insert into public.notifications(user_id,order_id,title,body) values(new.buyer_id,new.id,'판매자 취소',item);
      elsif seller_user is not null then
        insert into public.notifications(user_id,order_id,title,body) values(seller_user,new.id,'구매자 취소',item);
      end if;
    elsif new.status='expired' then
      title:=case when old.direct_payment_due_at is not null and old.status='accepted'
        then '입금 기한 만료' else '수락 기한 만료' end;
      insert into public.notifications(user_id,order_id,title,body) values(new.buyer_id,new.id,title,item);
      if seller_user is not null then
        insert into public.notifications(user_id,order_id,title,body) values(seller_user,new.id,title,item);
      end if;
    end if;
  elsif new.direct_payment_status is distinct from old.direct_payment_status then
    if new.direct_payment_status='payment_reported' and seller_user is not null then
      insert into public.notifications(user_id,order_id,title,body) values(seller_user,new.id,'입금 알림',item);
    elsif new.direct_payment_status='confirmed' then
      insert into public.notifications(user_id,order_id,title,body) values(new.buyer_id,new.id,'입금 확인',item);
    end if;
  elsif new.ship_change_fee is not null and old.ship_change_fee is null then
    insert into public.notifications(user_id,order_id,title,body) values(new.buyer_id,new.id,'일반택배 변경 요청',item);
  end if;
  return new;
end;
$$;


commit;
