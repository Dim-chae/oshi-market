-- 판매자가 자기 매물을 아예 삭제. 주문 이력이 있으면 order_items 외래키 때문에 지워지지 않는다(숨기기만)
create policy "own listing delete" on listings for delete to authenticated
  using (seller_id in (select id from sellers where user_id = (select auth.uid())));
