-- 판매 등록 고르기용 유명 장르·캐릭터 이름. 마작파이트걸(예시)은 뺀다

delete from listings l
where l.franchise_name = '마작파이트걸'
  and l.seller_id in (select id from sellers where user_id is null)
  and not exists (select 1 from order_items i where i.listing_id = l.id);
delete from products where franchise_id = 'mahjong-fight-girl';
delete from characters where franchise_id = 'mahjong-fight-girl';
delete from franchises where id = 'mahjong-fight-girl';

insert into franchises (id, name, aliases) values
  ('sanrio', '산리오', '{サンリオ,sanrio}'),
  ('pokemon', '포켓몬스터', '{포켓몬,ポケモン,pokemon}'),
  ('jujutsu', '주술회전', '{呪術廻戦,jujutsu kaisen}'),
  ('kimetsu', '귀멸의 칼날', '{귀칼,鬼滅の刃,demon slayer}'),
  ('haikyu', '하이큐!!', '{하이큐,ハイキュー,haikyu}'),
  ('bluelock', '블루 록', '{블루록,ブルーロック,blue lock}'),
  ('chainsaw', '체인소 맨', '{체인소맨,체인쏘맨,チェンソーマン,chainsaw man}'),
  ('spyfamily', '스파이 패밀리', '{스파패,SPY×FAMILY,spy family}'),
  ('oshinoko', '최애의 아이', '{최애아,推しの子,oshi no ko}'),
  ('bocchi', '봇치 더 록!', '{봇치,봇치더록,ぼっち・ざ・ろっく,bocchi}'),
  ('onepiece', '원피스', '{ワンピース,one piece}'),
  ('conan', '명탐정 코난', '{코난,名探偵コナン,conan}'),
  ('shinchan', '짱구는 못말려', '{짱구,クレヨンしんちゃん}'),
  ('bluearchive', '블루 아카이브', '{블아,ブルーアーカイブ,blue archive}'),
  ('genshin', '원신', '{原神,genshin}'),
  ('starrail', '붕괴: 스타레일', '{스타레일,붕스,崩壊スターレイル,star rail}')
on conflict (id) do nothing;

insert into characters (franchise_id, name, aliases)
select f, n, coalesce(a, '{}')::text[] from (values
  ('sanrio', '헬로키티', '{키티}'), ('sanrio', '마이멜로디', '{마멜}'), ('sanrio', '쿠로미', null),
  ('sanrio', '시나모롤', '{시나모}'), ('sanrio', '폼폼푸린', '{푸린}'), ('sanrio', '포차코', null),
  ('sanrio', '한교동', null), ('sanrio', '리틀 트윈 스타', '{키키,라라}'), ('sanrio', '케로케로케로피', '{케로피}'),
  ('pokemon', '피카츄', null), ('pokemon', '이브이', null), ('pokemon', '잠만보', null), ('pokemon', '푸린', null),
  ('pokemon', '고라파덕', null), ('pokemon', '파이리', null), ('pokemon', '꼬부기', null), ('pokemon', '이상해씨', null),
  ('pokemon', '뮤', null), ('pokemon', '메타몽', null), ('pokemon', '나옹', null), ('pokemon', '루카리오', null),
  ('pokemon', '님피아', null), ('pokemon', '따라큐', null),
  ('jujutsu', '고죠 사토루', '{고죠}'), ('jujutsu', '이타도리 유지', '{이타도리}'), ('jujutsu', '후시구로 메구미', '{메구미}'),
  ('jujutsu', '쿠기사키 노바라', '{노바라}'), ('jujutsu', '게토 스구루', '{게토}'), ('jujutsu', '료멘 스쿠나', '{스쿠나}'),
  ('jujutsu', '나나미 켄토', '{나나미}'), ('jujutsu', '이누마키 토게', '{이누마키}'), ('jujutsu', '판다', null),
  ('jujutsu', '젠인 마키', '{마키}'), ('jujutsu', '옷코츠 유타', '{유타}'),
  ('kimetsu', '카마도 탄지로', '{탄지로}'), ('kimetsu', '카마도 네즈코', '{네즈코}'), ('kimetsu', '아가츠마 젠이츠', '{젠이츠}'),
  ('kimetsu', '하시비라 이노스케', '{이노스케}'), ('kimetsu', '렌고쿠 쿄쥬로', '{렌고쿠}'), ('kimetsu', '토미오카 기유', '{기유}'),
  ('kimetsu', '코쵸우 시노부', '{시노부}'), ('kimetsu', '우즈이 텐겐', '{텐겐}'), ('kimetsu', '토키토 무이치로', '{무이치로}'),
  ('kimetsu', '칸로지 미츠리', '{미츠리}'),
  ('haikyu', '히나타 쇼요', '{히나타}'), ('haikyu', '카게야마 토비오', '{카게야마}'), ('haikyu', '오이카와 토오루', '{오이카와}'),
  ('haikyu', '쿠로오 테츠로', '{쿠로오}'), ('haikyu', '코즈메 켄마', '{켄마}'), ('haikyu', '츠키시마 케이', '{츠키시마}'),
  ('haikyu', '니시노야 유', '{니시노야}'), ('haikyu', '보쿠토 코타로', '{보쿠토}'), ('haikyu', '아카아시 케이지', '{아카아시}'),
  ('haikyu', '미야 아츠무', '{아츠무}'), ('haikyu', '미야 오사무', '{오사무}'), ('haikyu', '우시지마 와카토시', '{우시지마}'),
  ('bluelock', '이사기 요이치', '{이사기}'), ('bluelock', '바치라 메구루', '{바치라}'), ('bluelock', '치기리 효마', '{치기리}'),
  ('bluelock', '나기 세이시로', '{나기}'), ('bluelock', '미카게 레오', '{레오}'), ('bluelock', '이토시 린', '{린}'),
  ('bluelock', '이토시 사에', '{사에}'), ('bluelock', '쿠니가미 렌스케', '{쿠니가미}'), ('bluelock', '바로우 쇼에이', '{바로우}'),
  ('chainsaw', '덴지', null), ('chainsaw', '파워', null), ('chainsaw', '마키마', null), ('chainsaw', '하야카와 아키', '{아키}'),
  ('chainsaw', '포치타', null), ('chainsaw', '레제', null), ('chainsaw', '히메노', null),
  ('spyfamily', '아냐 포저', '{아냐}'), ('spyfamily', '로이드 포저', '{로이드}'), ('spyfamily', '요르 포저', '{요르}'),
  ('spyfamily', '본드 포저', '{본드}'),
  ('oshinoko', '호시노 아이', '{아이}'), ('oshinoko', '호시노 아쿠아', '{아쿠아}'), ('oshinoko', '호시노 루비', '{루비}'),
  ('oshinoko', '아리마 카나', '{카나}'), ('oshinoko', '쿠로카와 아카네', '{아카네}'),
  ('bocchi', '고토 히토리', '{봇치}'), ('bocchi', '이지치 니지카', '{니지카}'), ('bocchi', '야마다 료', '{료}'),
  ('bocchi', '키타 이쿠요', '{키타}'),
  ('onepiece', '몽키 D. 루피', '{루피}'), ('onepiece', '롤로노아 조로', '{조로}'), ('onepiece', '나미', null),
  ('onepiece', '상디', null), ('onepiece', '토니토니 쵸파', '{쵸파}'), ('onepiece', '니코 로빈', '{로빈}'),
  ('onepiece', '우솝', null), ('onepiece', '프랑키', null), ('onepiece', '브룩', null), ('onepiece', '징베', null),
  ('onepiece', '포트거스 D. 에이스', '{에이스}'), ('onepiece', '트라팔가 로', '{로우}'),
  ('conan', '에도가와 코난', '{코난}'), ('conan', '쿠도 신이치', '{신이치}'), ('conan', '아무로 토오루', '{아무로,후루야 레이}'),
  ('conan', '괴도 키드', '{키드}'), ('conan', '하이바라 아이', '{하이바라}'), ('conan', '모리 란', '{란}'),
  ('conan', '아카이 슈이치', '{아카이}'), ('conan', '핫토리 헤이지', '{헤이지}'),
  ('shinchan', '신짱구', '{짱구}'), ('shinchan', '흰둥이', null), ('shinchan', '신짱아', '{짱아}'),
  ('shinchan', '신형만', null), ('shinchan', '봉미선', null), ('shinchan', '맹구', null), ('shinchan', '철수', null),
  ('shinchan', '유리', null), ('shinchan', '훈이', null),
  ('bluearchive', '호시노', null), ('bluearchive', '시로코', null), ('bluearchive', '노노미', null),
  ('bluearchive', '세리카', null), ('bluearchive', '아야네', null), ('bluearchive', '아루', null),
  ('bluearchive', '무츠키', null), ('bluearchive', '히나', null), ('bluearchive', '유우카', null),
  ('bluearchive', '노아', null), ('bluearchive', '미카', null), ('bluearchive', '히후미', null),
  ('bluearchive', '아리스', null), ('bluearchive', '모모이', null), ('bluearchive', '미도리', null),
  ('genshin', '종려', null), ('genshin', '타르탈리아', '{공자}'), ('genshin', '벤티', null), ('genshin', '호두', null),
  ('genshin', '감우', null), ('genshin', '라이덴 쇼군', '{라이덴}'), ('genshin', '나히다', null), ('genshin', '푸리나', null),
  ('genshin', '느비예트', null), ('genshin', '카에데하라 카즈하', '{카즈하}'), ('genshin', '방랑자', '{스카라무슈}'),
  ('genshin', '소', null), ('genshin', '카미사토 아야카', '{아야카}'), ('genshin', '각청', null),
  ('starrail', '단항', null), ('starrail', '경원', null), ('starrail', '블레이드', null), ('starrail', '카프카', null),
  ('starrail', '은랑', null), ('starrail', '반디', null), ('starrail', '로빈', null), ('starrail', '아케론', null),
  ('starrail', '삼월칠일', null), ('starrail', '히메코', null), ('starrail', '웰트', null),
  ('frieren', '하이터', null), ('frieren', '아이젠', null), ('frieren', '자인', null), ('frieren', '위벨', null)
) v(f, n, a)
on conflict (franchise_id, name) do nothing;
