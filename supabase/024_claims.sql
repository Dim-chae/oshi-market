-- 클레임: 배송 중(shipped)인 주문에 구매자가 신고. 판매자는 부분환불 제안 / 반품 요청 / 이의(운영자 확인)
-- 부분환불은 구매자가 수락하면 거래 종료(completed), 반품은 판매자가 받았다고 하면 전액 환불(returned)

alter table orders drop constraint orders_status_check;
alter table orders add constraint orders_status_check
  check (status in ('paid', 'accepted', 'shipped', 'completed', 'declined', 'cancelled', 'expired', 'claimed', 'returned'));

create table claims (
  order_id uuid primary key references orders (id) on delete cascade,
  reason text not null check (reason in ('grade', 'missing', 'damaged', 'other')),
  detail text not null,
  photos text[] not null default '{}',
  -- open: 판매자 답 대기 / refund_offered: 부분환불 제안 / return_requested: 반품 요청 / returning: 반송 중
  -- disputed: 운영자 확인 / resolved: 끝 / withdrawn: 구매자가 취소
  status text not null default 'open'
    check (status in ('open', 'refund_offered', 'return_requested', 'returning', 'disputed', 'resolved', 'withdrawn')),
  refund_amount integer,
  return_tracking text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table claims enable row level security;
create policy "buyer or seller reads claim" on claims for select to authenticated
  using (order_id in (select id from orders));

-- 상태가 바뀌는 시점마다 상대방에게 알림
create function public.claim_note(p_order_id uuid, p_to_seller boolean, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  target uuid;
  item text;
begin
  select * into o from public.orders where id = p_order_id;
  select min(title) into item from public.order_items where order_id = p_order_id;
  if p_to_seller then select user_id into target from public.sellers where id = o.seller_id;
  else target := o.buyer_id; end if;
  if target is not null then
    insert into public.notifications (user_id, order_id, title, body) values (target, p_order_id, p_title, item);
  end if;
end;
$$;
revoke execute on function public.claim_note(uuid, boolean, text) from public, anon, authenticated;

-- 구매자: 신고
create function public.file_claim(p_order_id uuid, p_reason text, p_detail text, p_photos text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(trim(p_detail), '') = '' or cardinality(p_photos) = 0 then raise exception 'detail and photo required'; end if;
  update public.orders set status = 'claimed'
  where id = p_order_id and buyer_id = auth.uid() and status = 'shipped';
  if not found then raise exception 'cannot claim'; end if;
  insert into public.claims (order_id, reason, detail, photos) values (p_order_id, p_reason, trim(p_detail), p_photos);
  perform public.claim_note(p_order_id, true, '클레임 접수');
end;
$$;

-- 판매자: refund(금액) / return / dispute
create function public.respond_claim(p_order_id uuid, p_action text, p_amount integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id and seller_id = public.my_seller_id() and status = 'claimed';
  if not found then raise exception 'cannot respond'; end if;
  if p_action = 'refund' then
    if p_amount is null or p_amount <= 0 or p_amount > o.total then raise exception 'bad amount'; end if;
    update public.claims set status = 'refund_offered', refund_amount = p_amount
    where order_id = p_order_id and status in ('open', 'disputed');
    if not found then raise exception 'cannot respond'; end if;
    perform public.claim_note(p_order_id, false, '부분환불 제안');
  elsif p_action = 'return' then
    update public.claims set status = 'return_requested'
    where order_id = p_order_id and status in ('open', 'disputed');
    if not found then raise exception 'cannot respond'; end if;
    perform public.claim_note(p_order_id, false, '반품 요청');
  elsif p_action = 'dispute' then
    update public.claims set status = 'disputed' where order_id = p_order_id and status = 'open';
    if not found then raise exception 'cannot respond'; end if;
    perform public.claim_note(p_order_id, false, '판매자 이의 (운영자 확인)');
  else
    raise exception 'bad action';
  end if;
end;
$$;

-- 구매자: 부분환불 수락(거래 끝) / 거절(운영자 확인)
create function public.answer_refund(p_order_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.orders where id = p_order_id and buyer_id = auth.uid() and status = 'claimed';
  if not found then raise exception 'cannot answer'; end if;
  if p_accept then
    update public.claims set status = 'resolved', resolved_at = now()
    where order_id = p_order_id and status = 'refund_offered';
    if not found then raise exception 'cannot answer'; end if;
    update public.orders set status = 'completed', completed_at = now() where id = p_order_id;
    update public.listings set status = 'sold'
    where id in (select listing_id from public.order_items where order_id = p_order_id) and quantity = 0;
    perform public.claim_note(p_order_id, true, '부분환불 수락');
  else
    update public.claims set status = 'disputed' where order_id = p_order_id and status = 'refund_offered';
    if not found then raise exception 'cannot answer'; end if;
    perform public.claim_note(p_order_id, true, '부분환불 거절 (운영자 확인)');
  end if;
end;
$$;

-- 구매자: 반송 송장
create function public.ship_return(p_order_id uuid, p_tracking text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(trim(p_tracking), '') = '' then raise exception 'tracking required'; end if;
  perform 1 from public.orders where id = p_order_id and buyer_id = auth.uid() and status = 'claimed';
  if not found then raise exception 'cannot ship'; end if;
  update public.claims set status = 'returning', return_tracking = trim(p_tracking)
  where order_id = p_order_id and status = 'return_requested';
  if not found then raise exception 'cannot ship'; end if;
  perform public.claim_note(p_order_id, true, '반품 발송');
end;
$$;

-- 판매자: 반품 받음 → 전액 환불. 매물은 수량 돌려놓고 숨김(판매자가 확인 후 다시 올리기)
create function public.confirm_return(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.orders where id = p_order_id and seller_id = public.my_seller_id() and status = 'claimed';
  if not found then raise exception 'cannot confirm'; end if;
  update public.claims set status = 'resolved', resolved_at = now()
  where order_id = p_order_id and status = 'returning';
  if not found then raise exception 'cannot confirm'; end if;
  update public.orders set status = 'returned' where id = p_order_id;
  update public.listings set quantity = quantity + 1, status = 'hidden'
  where id in (select listing_id from public.order_items where order_id = p_order_id);
  perform public.claim_note(p_order_id, false, '반품 완료 (환불)');
end;
$$;

-- 구매자: 신고 취소 → 다시 배송 중
create function public.withdraw_claim(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.orders where id = p_order_id and buyer_id = auth.uid() and status = 'claimed';
  if not found then raise exception 'cannot withdraw'; end if;
  update public.claims set status = 'withdrawn', resolved_at = now()
  where order_id = p_order_id and status in ('open', 'refund_offered', 'return_requested', 'disputed');
  if not found then raise exception 'cannot withdraw'; end if;
  update public.orders set status = 'shipped' where id = p_order_id;
  perform public.claim_note(p_order_id, true, '클레임 취소');
end;
$$;
