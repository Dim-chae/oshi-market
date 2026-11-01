-- 오타쿠 장르만: 캐릭터 브랜드·디즈니 뺌
delete from characters where franchise_id in ('kakaofriends', 'bt21', 'mangom', 'molang', 'zanmang', 'disney');
delete from franchises where id in ('kakaofriends', 'bt21', 'mangom', 'molang', 'zanmang', 'disney')
  and not exists (select 1 from products p where p.franchise_id = franchises.id);
