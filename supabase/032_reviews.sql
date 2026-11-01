-- 거래 후기: 구매확정(completed)한 구매자가 주문마다 한 번. 별 1~5 + 한 줄(선택)
create table reviews (
  order_id uuid primary key references orders (id) on delete cascade,
  seller_id uuid not null references sellers (id),
  buyer_id uuid not null references auth.users (id),
  rating integer not null check (rating between 1 and 5),
  body text,
  created_at timestamptz not null default now()
);
create index reviews_seller_idx on reviews (seller_id, created_at desc);
alter table reviews enable row level security;
create policy "public read reviews" on reviews for select using (true);

create function public.write_review(p_order_id uuid, p_rating integer, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  seller_user uuid;
begin
  select * into o from public.orders where id = p_order_id and buyer_id = auth.uid() and status = 'completed';
  if not found then raise exception 'cannot review'; end if;
  insert into public.reviews (order_id, seller_id, buyer_id, rating, body)
  values (p_order_id, o.seller_id, o.buyer_id, p_rating, nullif(trim(p_body), ''));
  select user_id into seller_user from public.sellers where id = o.seller_id;
  if seller_user is not null then
    insert into public.notifications (user_id, order_id, title, body)
    values (seller_user, p_order_id, '새 후기', repeat('★', p_rating) || coalesce(' ' || nullif(trim(p_body), ''), ''));
  end if;
end;
$$;

-- 판매자 페이지용: 후기 + 작성자 닉네임
create function public.seller_reviews(p_seller_id uuid)
returns table (rating integer, body text, created_at timestamptz, nickname text)
language sql stable security definer set search_path = '' as $$
  select r.rating, r.body, r.created_at, coalesce(s.nickname, '구매자')
  from public.reviews r left join public.sellers s on s.user_id = r.buyer_id
  where r.seller_id = p_seller_id order by r.created_at desc limit 50
$$;
