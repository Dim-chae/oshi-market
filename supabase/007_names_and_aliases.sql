-- 오시마켓 7차: 작품·캐릭터를 목록에서 고르게. 다른 표기(별명)로 찾아도 같은 이름으로 모인다

alter table franchises add column aliases text[] not null default '{}';

update franchises set aliases = '{먼작귀,"먼가 작고 귀여운 녀석",ちいかわ,chiikawa}' where id = 'chiikawa';
update franchises set aliases = '{麻雀ファイトガール}' where id = 'mahjong-fight-girl';
update franchises set aliases = '{프리렌,葬送のフリーレン,frieren}' where id = 'frieren';
update franchises set aliases = '{미쿠,보컬로이드,初音ミク,miku}' where id = 'miku';

create table characters (
  id serial primary key,
  franchise_id text not null references franchises (id),
  name text not null,
  aliases text[] not null default '{}',
  unique (franchise_id, name)
);

alter table characters enable row level security;
create policy "public read" on characters for select using (true);

insert into characters (franchise_id, name, aliases) values
  ('chiikawa', '치이카와', '{}'),
  ('chiikawa', '하치와레', '{가르마}'),
  ('chiikawa', '우사기', '{토끼}'),
  ('chiikawa', '모몽가', '{하늘다람쥐}'),
  ('chiikawa', '랏코', '{해달}'),
  ('chiikawa', '쿠리만쥬', '{밤만쥬}'),
  ('chiikawa', '시사', '{}'),
  ('chiikawa', '카니', '{헌책방}'),
  ('mahjong-fight-girl', '더브리엘', '{}'),
  ('mahjong-fight-girl', '다이아', '{미츠모토 다이아}'),
  ('mahjong-fight-girl', '코코아', '{미츠모토 코코아}'),
  ('mahjong-fight-girl', '미츠바', '{안코쿠 미츠바}'),
  ('mahjong-fight-girl', '알로에', '{아로에,그림 알로에}'),
  ('frieren', '프리렌', '{}'),
  ('frieren', '페른', '{}'),
  ('frieren', '슈타르크', '{}'),
  ('frieren', '힘멜', '{}'),
  ('miku', '미쿠', '{하츠네 미쿠}'),
  ('miku', '린', '{카가미네 린}'),
  ('miku', '렌', '{카가미네 렌}'),
  ('miku', '루카', '{메구리네 루카}');
