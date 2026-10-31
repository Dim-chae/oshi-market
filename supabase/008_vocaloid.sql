-- 하츠네 미쿠 → 장르 '보컬로이드', 캐릭터 '하츠네 미쿠'
update franchises set name = '보컬로이드', aliases = '{보카로,VOCALOID,ボーカロイド}' where id = 'miku';
delete from characters where franchise_id = 'miku';
insert into characters (franchise_id, name, aliases) values
  ('miku', '하츠네 미쿠', '{미쿠,初音ミク,miku}'),
  ('miku', '카가미네 린', '{린}'),
  ('miku', '카가미네 렌', '{렌}'),
  ('miku', '메구리네 루카', '{루카}');
update listings set franchise_name = '보컬로이드', character = '하츠네 미쿠' where franchise_name = '하츠네 미쿠';
