-- 세트(일괄) 매물: 여러 장르·캐릭터를 태그로. 각 장르·캐릭터 화면에 "세트"로 같이 뜬다
alter table listings add column is_set boolean not null default false;
alter table listings add column set_franchises text[] not null default '{}';
alter table listings add column set_characters text[] not null default '{}';
create index listings_set_franchises on listings using gin (set_franchises) where is_set;
