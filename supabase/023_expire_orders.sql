-- 판매자가 24시간(accept_by) 안에 수락하지 않으면 자동 취소(expired). 매물 수량은 돌려놓는다
-- 일반택배 변경 요청에 구매자가 답하지 않은 주문도 같은 기한으로 정리
create extension if not exists pg_cron;

alter table orders drop constraint orders_status_check;
alter table orders add constraint orders_status_check
  check (status in ('paid', 'accepted', 'shipped', 'completed', 'declined', 'cancelled', 'expired'));

create function public.expire_orders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
begin
  with gone as (
    update public.orders set status = 'expired'
    where status = 'paid' and accept_by < now()
    returning id
  )
  select array_agg(id) into ids from gone;
  if ids is null then return 0; end if;
  update public.listings
  set quantity = quantity + 1, status = case when status = 'reserved' then 'active' else status end
  where id in (select listing_id from public.order_items where order_id = any(ids));
  return cardinality(ids);
end;
$$;
revoke execute on function public.expire_orders() from public, anon, authenticated;

-- 자동 취소 알림: 구매자·판매자 둘 다
create or replace function public.notify_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  seller_user uuid;
  item text;
begin
  select user_id into seller_user from public.sellers where id = new.seller_id;
  select min(title) into item from public.order_items where order_id = new.id;
  if new.status is distinct from old.status then
    if new.status = 'accepted' then
      insert into public.notifications (user_id, order_id, title, body) values (new.buyer_id, new.id, '주문 수락', item);
    elsif new.status = 'shipped' then
      insert into public.notifications (user_id, order_id, title, body) values (new.buyer_id, new.id, '발송 시작', item);
    elsif new.status = 'completed' and seller_user is not null then
      insert into public.notifications (user_id, order_id, title, body) values (seller_user, new.id, '구매확정', item);
    elsif new.status = 'declined' then
      insert into public.notifications (user_id, order_id, title, body) values (new.buyer_id, new.id, '판매자 취소 (환불)', item);
    elsif new.status = 'cancelled' and seller_user is not null then
      insert into public.notifications (user_id, order_id, title, body) values (seller_user, new.id, '구매자 취소', item);
    elsif new.status = 'expired' then
      insert into public.notifications (user_id, order_id, title, body) values (new.buyer_id, new.id, '수락 기한 지나 자동 취소 (환불)', item);
      if seller_user is not null then
        insert into public.notifications (user_id, order_id, title, body) values (seller_user, new.id, '수락 기한 지나 자동 취소', item);
      end if;
    end if;
  elsif new.ship_change_fee is not null and old.ship_change_fee is null then
    insert into public.notifications (user_id, order_id, title, body) values (new.buyer_id, new.id, '일반택배 변경 요청', item);
  end if;
  return new;
end;
$$;

select cron.schedule('expire-orders', '*/10 * * * *', 'select public.expire_orders()');
