-- 오시마켓 4차: 예시 매물을 실제 굿즈 사진으로 교체 (사진은 앱의 /samples 폴더)

delete from listings;
delete from products;

insert into franchises (id, name) values
  ('mahjong-fight-girl', '마작파이트걸'),
  ('frieren', '장송의 프리렌'),
  ('miku', '하츠네 미쿠');

-- 카탈로그 상품
insert into products (id, franchise_id, name, type, series, character) values
  ('c1', 'chiikawa', '우사기투성이 쿠지 D상 마스코트 (가위)', 'mascot', '우사기투성이 쿠지', '우사기'),
  ('c2', 'chiikawa', '랏코 후와코로 마스코트', 'mascot', null, '랏코'),
  ('c3', 'chiikawa', '랏코 포징 누이', 'plush', null, '랏코'),
  ('c4', 'chiikawa', '우사기 죄수복 미니 피규어 (가챠)', 'figure', null, '우사기'),
  ('m1', 'mahjong-fight-girl', '더브리엘 피규어', 'figure', '피규어 컬렉션', '더브리엘'),
  ('m2', 'mahjong-fight-girl', '미츠모토 다이아 서큐버스 치어코스 피규어', 'figure', '피규어 컬렉션', '다이아'),
  ('m3', 'mahjong-fight-girl', '미츠모토 코코아 서큐버스 치어코스 피규어', 'figure', '피규어 컬렉션', '코코아'),
  ('m4', 'mahjong-fight-girl', '안코쿠 미츠바 피규어', 'figure', '피규어 컬렉션', '미츠바'),
  ('m5', 'mahjong-fight-girl', '그림 알로에 바니 피규어', 'figure', '피규어 컬렉션', '알로에');

-- 판매자 001 피규어상자 / 002 모몽가 / 003 우사기
insert into listings (product_id, title, franchise_name, character, seller_id, price, body_grade, box_grade, sealed, memo, photos, created_at) values
  ('c1', null, '치이카와', '우사기', '00000000-0000-0000-0000-000000000003', 16000, 'A', 'none', true, '봉투 미개봉이에요', '{/samples/usagi-scissors.jpg}', '2026-11-01 10:00'),
  ('c1', null, '치이카와', '우사기', '00000000-0000-0000-0000-000000000002', 14000, 'A', 'none', true, null, '{/samples/usagi-scissors.jpg}', '2026-10-30 21:00'),
  ('c2', null, '치이카와', '랏코', '00000000-0000-0000-0000-000000000003', 12000, 'A', 'none', true, null, '{/samples/rakko.jpg}', '2026-10-31 15:00'),
  ('c3', null, '치이카와', '랏코', '00000000-0000-0000-0000-000000000003', 18000, 'A', 'none', true, '마스코트랑 같이 사면 할인돼요', '{/samples/rakko.jpg}', '2026-10-31 15:01'),
  ('c4', null, '치이카와', '우사기', '00000000-0000-0000-0000-000000000002', 7000, 'A', 'none', false, '캡슐·설명서 없이 본체만', '{/samples/usagi-sofubi.jpg}', '2026-10-29 12:00'),
  (null, '치이카와 코인 (중치마 사은품)', '치이카와', null, '00000000-0000-0000-0000-000000000002', 9000, 'A', 'A', true, '케이스째 미개봉', '{/samples/chiikawa-coin.jpg}', '2026-10-31 20:00'),
  ('m1', null, '마작파이트걸', '더브리엘', '00000000-0000-0000-0000-000000000001', 20000, 'A', 'A', true, null, '{/samples/mfg-dabriel.jpg}', '2026-10-31 11:00'),
  ('m2', null, '마작파이트걸', '다이아', '00000000-0000-0000-0000-000000000001', 18000, 'A', 'A', true, null, '{/samples/mfg-dia.jpg}', '2026-10-31 11:01'),
  ('m3', null, '마작파이트걸', '코코아', '00000000-0000-0000-0000-000000000001', 12000, 'A', 'A', true, null, '{/samples/mfg-cocoa.jpg}', '2026-10-31 11:02'),
  ('m4', null, '마작파이트걸', '미츠바', '00000000-0000-0000-0000-000000000001', 17000, 'A', 'A', true, null, '{/samples/mfg-mitsuba.jpg}', '2026-10-31 11:03'),
  ('m5', null, '마작파이트걸', '알로에', '00000000-0000-0000-0000-000000000001', 17000, 'A', 'A', true, null, '{/samples/mfg-aloe.jpg}', '2026-10-31 11:04'),
  ('m1', null, '마작파이트걸', '더브리엘', '00000000-0000-0000-0000-000000000002', 22000, 'A', 'B', true, '박스 모서리 살짝 눌림', '{/samples/mfg-dabriel.jpg}', '2026-10-28 18:00'),
  (null, '프리렌 Coreful 피규어', '장송의 프리렌', '프리렌', '00000000-0000-0000-0000-000000000001', 18000, 'A', 'B', true, '박스 한쪽 눌림, 모서리 까짐 있어요', '{/samples/frieren-coreful.jpg}', '2026-10-30 09:00'),
  (null, '하츠네 미쿠 생일 피규어 2025·2026 일괄', '하츠네 미쿠', '미쿠', '00000000-0000-0000-0000-000000000003', 45000, 'A', 'none', false, '개봉 후 진열만 했어요', '{/samples/miku-birthday.jpg}', '2026-10-27 22:00');
