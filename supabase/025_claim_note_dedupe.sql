-- 클레임 끝(부분환불 수락)으로 completed가 되면 "구매확정" 알림은 따로 보내지 않는다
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
    elsif new.status = 'shipped' and old.status = 'accepted' then
      insert into public.notifications (user_id, order_id, title, body) values (new.buyer_id, new.id, '발송 시작', item);
    elsif new.status = 'completed' and old.status = 'shipped' and seller_user is not null then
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
