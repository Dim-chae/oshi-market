-- 일반택배·반값택배. 판매자는 방법별 배송비를, 매물마다 가능한 방법을 정한다
alter table sellers add column half_shipping_fee integer not null default 2000;
alter table listings add column ship_methods text[] not null default '{normal}'
  check (ship_methods <@ array['normal', 'half'] and cardinality(ship_methods) > 0);
update listings set ship_methods = '{normal,half}' where goods_type in ('mascot', 'badge', 'acrylic', 'etc');
