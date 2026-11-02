-- 빈 단어 조합을 모두 사용한 뒤에만 숫자 접미사를 붙인다. 기존 닉네임은 유지한다.
begin;

create table public.signup_nickname_pool (
  id integer primary key,
  nickname text not null unique
);
alter table public.signup_nickname_pool enable row level security;
revoke all on public.signup_nickname_pool from public, anon, authenticated;

insert into public.signup_nickname_pool (id, nickname)
select row_number() over (order by m.position, n.position)::integer, m.word || n.word
from unnest(array[
    '졸린','느긋한','작은','포근한','말랑한','조용한','나른한','따뜻한',
    '둥근','느린','보송한','반짝이는','사뿐한','수줍은','느슨한','산뜻한',
    '차분한','은은한','달콤한','고요한','몽글한','폭신한','소담한','담백한',
    '아늑한','가벼운','잔잔한','해맑은','다정한','새벽의','구름속','햇살속',
    '싱그러운','푸른','하얀','노란','분홍빛','보랏빛','초록빛','금빛',
    '은빛','달빛의','별빛의','봄날의','여름의','가을의','겨울의','아침의',
    '오후의','저녁의','밤하늘의','숲속의','바닷가의','산책하는','꿈꾸는','춤추는',
    '노래하는','미소짓는','웃는','쉬어가는','기다리는','반가운','반듯한','곱슬한',
    '동그란','네모난','쪼그만','커다란','오동통한','통통한','도톰한','장난스런',
    '산들한','수수한','당찬','상큼한','시원한','가뿐한','뽀얀','뽀송한',
    '폭닥한','살랑이는','찰랑이는','빛나는','조그만','부드러운','향긋한','향기로운',
    '청량한','선선한','따스한','화사한','쑥스러운','엉뚱한','호기심많은','용감한',
    '씩씩한','신나는','즐거운','행복한'
]) with ordinality as m(word, position)
cross join unnest(array[
    '푸딩','수달','모찌','소금빵','만두','구름','복숭아','고양이',
    '토끼','식빵','우유','두부','감자','밤톨','쿠키','솜사탕',
    '귤','찹쌀떡','바닐라','버터','호두','참새','다람쥐','고슴도치',
    '오리','병아리','햄스터','라떼','크림','도토리','딸기','마카롱',
    '붕어빵','호빵','찐빵','단팥빵','크루아상','베이글','도넛','머핀',
    '스콘','와플','팬케이크','카스텔라','롤케이크','치즈케이크','타르트','파이',
    '슈크림','생크림','초코칩','초콜릿','코코아','캐러멜','젤리','사탕',
    '알사탕','초코볼','꿀떡','인절미','송편','백설기','경단','약과',
    '한과','강정','누룽지','쌀과자','쌀알','보리','밀알','옥수수',
    '고구마','단호박','당근','완두콩','강낭콩','땅콩','아몬드','피스타치오',
    '캐슈넛','참깨','흑임자','콩가루','팥','앙금','연유','요거트',
    '아이스크림','샤베트','빙수','팥빙수','딸기우유','바나나우유','초코우유','두유',
    '밀크티','녹차','말차','홍차','보리차','유자차','레몬차','대추차',
    '생강차','꿀차','오미자차','에이드','레모네이드','스무디','코코넛','망고',
    '바나나','사과','배','자두','살구','앵두','체리','블루베리',
    '라즈베리','블랙베리','포도','청포도','머루','다래','키위','파인애플',
    '멜론','수박','참외','감','홍시','곶감','무화과','석류',
    '리치','레몬','라임','유자','오렌지','한라봉','금귤','밤',
    '대추','잣','호박씨','해바라기씨','모래별','조약돌','자갈','솔방울',
    '솔잎','풀잎','새싹','꽃잎','이슬','눈송이','빗방울','물방울',
    '도마뱀','카피바라','쿼카','판다','펭귄','북극곰','바다표범','돌고래',
    '고래','해달','사막여우','여우','너구리','라쿤','사슴','알파카',
    '양','염소','코알라','나무늘보','미어캣','강아지','부엉이','올빼미',
    '까치','제비','비둘기','종달새','뱁새','딱새','두루미','백조',
    '고니','물총새','나비','잠자리','무당벌레','반딧불이','달팽이','벌새'
]) with ordinality as n(word, position);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  last_id integer;
  start_id integer;
  base_name text;
  candidate text;
  suffix integer := 1;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('oshi-market:signup-nickname', 0));
  select max(id) into last_id from public.signup_nickname_pool;
  if last_id is null then raise exception 'default nickname pool unavailable'; end if;
  start_id := 1 + floor(random() * last_id)::integer;

  -- 임의의 시작 위치에서 한 바퀴만 탐색한다. 빈 조합이 있으면 숫자를 붙이지 않는다.
  select p.nickname into candidate from public.signup_nickname_pool p
    where p.id >= start_id and not exists (select 1 from public.sellers s where s.nickname = p.nickname)
    order by p.id limit 1;
  if candidate is null then
    select p.nickname into candidate from public.signup_nickname_pool p
      where p.id < start_id and not exists (select 1 from public.sellers s where s.nickname = p.nickname)
      order by p.id limit 1;
  end if;
  if candidate is null then
    select nickname into base_name from public.signup_nickname_pool where id = start_id;
    candidate := base_name;
    while exists (select 1 from public.sellers where nickname = candidate) loop
      suffix := suffix + 1;
      candidate := base_name || suffix::text;
    end loop;
  end if;
  insert into public.sellers (user_id, nickname) values (new.id, candidate);
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
commit;
