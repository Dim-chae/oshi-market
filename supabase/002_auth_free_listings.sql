-- 오시마켓 2차: 로그인한 사람이 매물 등록, 카탈로그 밖 자유 매물, 작품·캐릭터 분류

-- 상품에 캐릭터
alter table products add column character text;
update products set character = '치이카와' where id in ('p1', 'p4');
update products set character = '하치와레' where id in ('p2', 'p7');
update products set character = '우사기' where id in ('p3', 'p5');
update products set character = '모몽가' where id = 'p6';
update products set character = '쿠리만쥬' where id = 'p8';

-- 매물: 카탈로그 상품이 없어도 제목만으로 올릴 수 있게. 작품·캐릭터는 매물에도 적어서 바로 모아 본다
alter table listings alter column product_id drop not null;
alter table listings add column title text;
alter table listings add column franchise_name text;
alter table listings add column character text;
update listings l set franchise_name = f.name, character = p.character
  from products p join franchises f on f.id = p.franchise_id
  where p.id = l.product_id;
alter table listings alter column franchise_name set not null;
alter table listings add constraint listings_has_name check (product_id is not null or title is not null);
create index listings_character_active on listings (franchise_name, character) where status = 'active';

-- 가입하면 판매자 프로필 자동 생성. 닉네임은 나중에 바꿀 수 있게
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sellers (user_id, nickname)
  values (new.id, '덕친' || lpad(floor(random() * 10000)::text, 4, '0'));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 쓰기: 본인 것만
create policy "own seller update" on sellers for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own listing insert" on listings for insert to authenticated
  with check (seller_id in (select id from sellers where user_id = (select auth.uid())));

create policy "own listing update" on listings for update to authenticated
  using (seller_id in (select id from sellers where user_id = (select auth.uid())));
