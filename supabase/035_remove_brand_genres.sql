-- 캐릭터 브랜드 쪽에 가까운 장르도 뺀다 (리락쿠마·스밋코구라시·지브리·짱구). 필요하면 사용자가 직접 입력
delete from listings where franchise_name = '짱구는 못말려'
  and seller_id in (select id from sellers where user_id is null)
  and not exists (select 1 from order_items i where i.listing_id = listings.id);
delete from products where franchise_id in ('rilakkuma', 'sumikko', 'ghibli', 'shinchan')
  and not exists (select 1 from listings l where l.product_id = products.id);
delete from characters where franchise_id in ('rilakkuma', 'sumikko', 'ghibli', 'shinchan');
delete from franchises where id in ('rilakkuma', 'sumikko', 'ghibli', 'shinchan')
  and not exists (select 1 from products p where p.franchise_id = franchises.id);
