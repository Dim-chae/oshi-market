-- 관심 장르 (franchises.id). 로그인 안 했으면 브라우저에만 저장
alter table sellers add column interests text[] not null default '{}';
