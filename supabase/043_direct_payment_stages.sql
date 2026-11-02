-- 직접 이체의 입금 상태는 주문 수락·배송 상태와 별도로 관리한다. 실제 송금 연동 없음.
begin;

alter table public.orders
  add column direct_payment_status text,
  add column direct_payment_due_at timestamptz,
  add column direct_payment_reported_at timestamptz,
  add column direct_payment_confirmed_at timestamptz,
  add column direct_bank jsonb;

-- 과거 주문에 실제 입금 확인 이력을 만들어 넣지 않는다.
update public.orders set direct_payment_status = case
  when status in ('shipped','completed','claimed','returned') then 'legacy_unverified'
  else 'awaiting_payment' end
where payment_method='direct';
update public.orders o set direct_payment_due_at=now()+interval '24 hours',
  direct_bank=(select jsonb_build_object('bank',b.bank,'account',b.account,'holder',b.holder)
    from public.seller_bank b where b.seller_id=o.seller_id)
where payment_method='direct' and status='accepted';

alter table public.orders add constraint orders_direct_payment_check check (
  (payment_method='safe' and direct_payment_status is null and direct_payment_due_at is null
    and direct_payment_reported_at is null and direct_payment_confirmed_at is null and direct_bank is null)
  or (payment_method='direct' and direct_payment_status is not null
    and direct_payment_status in ('awaiting_payment','payment_reported','confirmed','legacy_unverified')
    and (direct_payment_status not in ('payment_reported','confirmed') or direct_payment_reported_at is not null)
    and (direct_payment_status<>'confirmed' or direct_payment_confirmed_at is not null)
    and (direct_payment_status<>'legacy_unverified' or status in ('shipped','completed','claimed','returned')))
);

create function public.initialize_direct_payment() returns trigger
language plpgsql set search_path='' as $$
begin
  new.direct_payment_status := case when new.payment_method='direct' then 'awaiting_payment' end;
  new.direct_payment_due_at := null;
  new.direct_payment_reported_at := null;
  new.direct_payment_confirmed_at := null;
  new.direct_bank := null;
  return new;
end;
$$;
revoke all on function public.initialize_direct_payment() from public,anon,authenticated;
create trigger initialize_direct_payment before insert on public.orders
for each row execute function public.initialize_direct_payment();

-- 같은 매물의 여러 주문을 한 번에 취소해도 주문 수만큼 재고를 돌려놓는다.
create function public.restore_order_stock(p_ids uuid[]) returns void
language sql security definer set search_path='' as $$
  update public.listings l set quantity=l.quantity+r.n,
    status=case when l.status='reserved' then 'active' else l.status end
  from (select listing_id,count(*)::integer n from public.order_items
    where order_id=any(p_ids) group by listing_id) r where l.id=r.listing_id;
$$;
revoke all on function public.restore_order_stock(uuid[]) from public,anon,authenticated;

create or replace function public.respond_order(p_order_id uuid,p_accept boolean) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
  if p_accept is null then raise exception 'response required'; end if;
  select * into o from public.orders where id=p_order_id and seller_id=public.my_seller_id()
    and status='paid' and ship_change_fee is null and accept_by>now() for update;
  if not found then raise exception 'cannot respond'; end if;
  if p_accept then
    update public.orders set status='accepted',accepted_at=now(),
      direct_payment_due_at=case when o.payment_method='direct' then now()+interval '24 hours' end,
      direct_bank=case when o.payment_method='direct' then
        (select jsonb_build_object('bank',b.bank,'account',b.account,'holder',b.holder)
          from public.seller_bank b where b.seller_id=o.seller_id) end
    where id=p_order_id;
  else
    update public.orders set status='declined' where id=p_order_id;
    perform public.restore_order_stock(array[p_order_id]);
    update public.listings set status='hidden'
      where id in (select listing_id from public.order_items where order_id=p_order_id);
  end if;
end;
$$;

create function public.report_direct_payment(p_order_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.orders set direct_payment_status='payment_reported',direct_payment_reported_at=now()
  where id=p_order_id and buyer_id=auth.uid() and payment_method='direct' and status='accepted'
    and direct_payment_status='awaiting_payment' and direct_payment_due_at>now();
  if not found then raise exception 'cannot report payment'; end if;
end;
$$;

create function public.confirm_direct_payment(p_order_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.orders set direct_payment_status='confirmed',direct_payment_confirmed_at=now()
  where id=p_order_id and seller_id=public.my_seller_id() and payment_method='direct'
    and status='accepted' and direct_payment_status='payment_reported';
  if not found then raise exception 'cannot confirm payment'; end if;
end;
$$;

create function public.cancel_direct_order(p_order_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.orders set status='cancelled'
  where id=p_order_id and payment_method='direct'
    and (buyer_id=auth.uid() or seller_id=public.my_seller_id())
    and (status='paid' or (status='accepted' and direct_payment_status='awaiting_payment'));
  if not found then raise exception 'cannot cancel payment order'; end if;
  perform public.restore_order_stock(array[p_order_id]);
end;
$$;

create or replace function public.ship_order(p_order_id uuid,p_company text,p_number text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if coalesce(trim(p_company),'')='' or coalesce(trim(p_number),'')='' then raise exception 'tracking required'; end if;
  update public.orders set status='shipped',shipped_at=now(),
    tracking_company=trim(p_company),tracking_number=trim(p_number)
  where id=p_order_id and seller_id=public.my_seller_id() and status='accepted'
    and (payment_method='safe' or direct_payment_status='confirmed');
  if not found then raise exception 'cannot ship'; end if;
end;
$$;

create or replace function public.answer_ship_change(p_order_id uuid,p_accept boolean,p_address text) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders; ship integer; fee integer;
begin
  if p_accept is null then raise exception 'response required'; end if;
  select * into o from public.orders where id=p_order_id and buyer_id=auth.uid()
    and status='paid' and ship_change_fee is not null and accept_by>now() for update;
  if not found then raise exception 'cannot answer'; end if;
  if p_accept then
    if coalesce(trim(p_address),'')='' then raise exception 'address required'; end if;
    ship:=o.shipping_fee+o.ship_change_fee;
    fee:=case when o.payment_method='safe' then round((o.items_total-o.discount+ship)*0.03) else 0 end;
    update public.orders set ship_method='normal',shipping_fee=ship,buyer_fee=fee,
      total=o.items_total-o.discount+ship+fee,recipient_address=trim(p_address),
      pickup_chain=null,pickup_store=null,ship_change_fee=null,status='accepted',accepted_at=now(),
      direct_payment_due_at=case when o.payment_method='direct' then now()+interval '24 hours' end,
      direct_bank=case when o.payment_method='direct' then
        (select jsonb_build_object('bank',b.bank,'account',b.account,'holder',b.holder)
          from public.seller_bank b where b.seller_id=o.seller_id) end
    where id=p_order_id;
  else
    update public.orders set status='cancelled' where id=p_order_id;
    perform public.restore_order_stock(array[p_order_id]);
  end if;
end;
$$;

create or replace function public.order_bank(p_order_id uuid) returns table(bank text,account text,holder text)
language sql stable security definer set search_path='' as $$
  select o.direct_bank->>'bank',o.direct_bank->>'account',o.direct_bank->>'holder'
  from public.orders o where o.id=p_order_id and o.buyer_id=auth.uid() and o.payment_method='direct'
    and o.status='accepted' and o.direct_payment_status in ('awaiting_payment','payment_reported')
    and o.direct_bank is not null;
$$;

create or replace function public.expire_orders() returns integer
language plpgsql security definer set search_path='' as $$
declare ids uuid[];
begin
  with gone as (
    update public.orders set status='expired' where
      (status='paid' and accept_by<now()) or
      (status='accepted' and payment_method='direct' and direct_payment_status='awaiting_payment' and direct_payment_due_at<now())
    returning id
  ) select array_agg(id) into ids from gone;
  if ids is null then return 0; end if;
  perform public.restore_order_stock(ids);
  return cardinality(ids);
end;
$$;
revoke all on function public.expire_orders() from public,anon,authenticated;

-- 배송·클레임의 기존 알림 조건을 유지하고 입금 알림을 추가한다.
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
      insert into public.notifications(user_id,order_id,title,body) values(seller_user,new.id,'입금 알림 (테스트)',item);
    elsif new.direct_payment_status='confirmed' then
      insert into public.notifications(user_id,order_id,title,body) values(new.buyer_id,new.id,'입금 확인 (테스트)',item);
    end if;
  elsif new.ship_change_fee is not null and old.ship_change_fee is null then
    insert into public.notifications(user_id,order_id,title,body) values(new.buyer_id,new.id,'일반택배 변경 요청',item);
  end if;
  return new;
end;
$$;

revoke all on function public.report_direct_payment(uuid),public.confirm_direct_payment(uuid),
  public.cancel_direct_order(uuid),public.respond_order(uuid,boolean),public.ship_order(uuid,text,text),
  public.answer_ship_change(uuid,boolean,text),public.order_bank(uuid) from public,anon;
grant execute on function public.report_direct_payment(uuid),public.confirm_direct_payment(uuid),
  public.cancel_direct_order(uuid),public.respond_order(uuid,boolean),public.ship_order(uuid,text,text),
  public.answer_ship_change(uuid,boolean,text),public.order_bank(uuid) to authenticated;

commit;
