-- 신규 가입 기본 닉네임만 변경한다. 기존 회원의 이름은 유지한다.
begin;

create index if not exists sellers_nickname_idx on public.sellers (nickname);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  modifiers text[] := array[
    '졸린','느긋한','작은','포근한','말랑한','조용한','나른한','따뜻한',
    '둥근','느린','보송한','반짝이는','사뿐한','수줍은','느슨한','산뜻한',
    '차분한','은은한','달콤한','고요한','몽글한','폭신한','소담한','담백한',
    '아늑한','가벼운','잔잔한','해맑은','다정한','새벽의','구름속','햇살속'
  ];
  nouns text[] := array[
    '푸딩','수달','모찌','소금빵','만두','구름','복숭아','고양이',
    '토끼','식빵','우유','두부','감자','밤톨','쿠키','솜사탕',
    '귤','찹쌀떡','바닐라','버터','호두','참새','다람쥐','고슴도치',
    '오리','병아리','햄스터','라떼','크림','도토리','딸기','마카롱'
  ];
  base_name text;
  candidate text;
  suffix integer := 1;
begin
  -- 동시 가입끼리 같은 이름을 선택하지 않도록 발급을 직렬화한다.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('oshi-market:signup-nickname', 0));
  base_name := modifiers[1 + floor(random() * cardinality(modifiers))::integer]
    || nouns[1 + floor(random() * cardinality(nouns))::integer];
  candidate := base_name;
  while exists (select 1 from public.sellers where nickname = candidate) loop
    suffix := suffix + 1;
    candidate := base_name || suffix::text;
  end loop;
  insert into public.sellers (user_id, nickname) values (new.id, candidate);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
commit;
