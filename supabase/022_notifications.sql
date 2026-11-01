-- 사이트 안 알림. 주문이 생기거나 상태가 바뀌면 DB 트리거가 상대방에게 쌓는다
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  order_id uuid references orders (id) on delete cascade,
  title text not null,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);

alter table notifications enable row level security;
create policy "own notifications read" on notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own notifications mark read" on notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.notify_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  seller_user uuid;
  item text;
  n integer;
begin
  select user_id into seller_user from public.sellers where id = new.seller_id;
  select min(title), count(*) into item, n from public.order_items where order_id = new.id;
  -- order_items는 주문 뒤에 들어가서, 새 주문 알림은 order_items 트리거에서 보낸다
  if tg_op = 'UPDATE' then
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
      end if;
    elsif new.ship_change_fee is not null and old.ship_change_fee is null then
      insert into public.notifications (user_id, order_id, title, body) values (new.buyer_id, new.id, '일반택배 변경 요청', item);
    end if;
  end if;
  return new;
end;
$$;

create trigger orders_notify after update on orders
  for each row execute function public.notify_order();

-- 새 주문: 주문의 첫 상품이 들어갈 때 판매자에게 한 번
create function public.notify_new_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  seller_user uuid;
begin
  if exists (select 1 from public.notifications where order_id = new.order_id and title = '새 주문') then
    return new;
  end if;
  select s.user_id into seller_user
  from public.orders o join public.sellers s on s.id = o.seller_id where o.id = new.order_id;
  if seller_user is not null then
    insert into public.notifications (user_id, order_id, title, body) values (seller_user, new.order_id, '새 주문', new.title);
  end if;
  return new;
end;
$$;

create trigger order_items_notify after insert on order_items
  for each row execute function public.notify_new_order();
