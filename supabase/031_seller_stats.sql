-- 판매자 페이지: 거래 완료 수는 주문 권한(RLS) 밖이라 함수로 숫자만 공개
create function public.seller_completed_count(p_seller_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.orders where seller_id = p_seller_id and status = 'completed'
$$;
