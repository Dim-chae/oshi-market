-- 매물에도 굿즈 종류. 종류에 따라 포장을 박스·봉투로 부른다
alter table listings add column goods_type text
  check (goods_type in ('plush', 'mascot', 'figure', 'acrylic', 'badge', 'etc'));
update listings l set goods_type = p.type from products p where p.id = l.product_id;
update listings set goods_type = 'figure' where product_id is null and title like any (array['%피규어%']);
update listings set goods_type = 'etc' where goods_type is null;
alter table listings alter column goods_type set not null;
