-- 홈 배너·종류 바로가기용: 030에서 장르 균형 때문에 숨긴 실물 사진 예시 매물(public/samples)을 다시 판매 중으로
update listings set status = 'active'
where seller_id in (select id from sellers where user_id is null)
  and status = 'hidden' and quantity > 0 and removed_at is null
  and photos[1] like '/samples/%';
