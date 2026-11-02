begin;

alter table public.products
 add column catalog_code text check(catalog_code is null or length(catalog_code) between 1 and 64),
 add column original_name text check(original_name is null or length(original_name)<=200),
 add column variant text check(variant is null or length(variant)<=100),
 add column source_url text check(source_url is null or (source_url ~ '^https://' and length(source_url)<=2000));
create unique index products_catalog_code on public.products(lower(catalog_code)) where catalog_code is not null;

create function public.guard_catalog_metadata() returns trigger
language plpgsql set search_path='' as $$
begin
 if current_user in ('anon','authenticated') then
  if tg_op='INSERT' then
   if new.catalog_code is not null or new.original_name is not null or new.variant is not null or new.source_url is not null then raise exception 'catalog admin only'; end if;
  elsif row(new.catalog_code,new.original_name,new.variant,new.source_url) is distinct from row(old.catalog_code,old.original_name,old.variant,old.source_url) then raise exception 'catalog admin only';
  end if;
 end if;
 return new;
end;
$$;
create trigger products_catalog_metadata before insert or update on public.products
 for each row execute function public.guard_catalog_metadata();

create function public.save_catalog_product(p_id text,p_name text,p_franchise text,p_character text,p_type text,
 p_photo text,p_series text default '',p_code text default '',p_original text default '',p_variant text default '',
 p_source text default '',p_image_confirmed boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare existing public.products; result text;
begin
 if not public.is_admin() then raise exception 'admin only'; end if;
 if p_name is null or length(trim(p_name)) not between 1 and 200
  or not exists(select 1 from public.franchises where id=p_franchise)
  or p_type is null or p_type not in ('plush','mascot','figure','acrylic','badge','stationery','living','bag','apparel','etc')
  or p_photo is null or p_photo !~ '^https?://' then raise exception 'invalid catalog'; end if;
 if length(coalesce(p_character,''))>100 or length(coalesce(p_series,''))>100 then raise exception 'invalid catalog'; end if;
 if p_id is not null then
  select * into existing from public.products where id=p_id for update;
  if not found then raise exception 'product unavailable'; end if;
  -- Shared classification changes need explicit listing reclassification, not silent edits.
  if exists(select 1 from public.listings where product_id=p_id) and
    row(existing.franchise_id,existing.character,existing.type) is distinct from row(p_franchise,nullif(trim(p_character),''),p_type)
    then raise exception 'linked classification immutable'; end if;
 end if;
 if (p_id is null or p_photo is distinct from existing.photo) and p_image_confirmed is distinct from true then raise exception 'image confirmation required'; end if;
 if p_id is null then
  insert into public.products(name,franchise_id,character,type,photo,series,catalog_code,original_name,variant,source_url,status,created_by)
   values(trim(p_name),p_franchise,nullif(trim(p_character),''),p_type,p_photo,nullif(trim(p_series),''),nullif(trim(p_code),''),nullif(trim(p_original),''),nullif(trim(p_variant),''),nullif(trim(p_source),''),'pending',auth.uid()) returning id into result;
 else
  update public.products set name=trim(p_name),franchise_id=p_franchise,character=nullif(trim(p_character),''),type=p_type,photo=p_photo,
   series=nullif(trim(p_series),''),catalog_code=nullif(trim(p_code),''),original_name=nullif(trim(p_original),''),variant=nullif(trim(p_variant),''),source_url=nullif(trim(p_source),''),
   aliases=case when name<>trim(p_name) and not(name=any(aliases)) then array_append(aliases,name) else aliases end
   where id=p_id returning id into result;
 end if;
 return result;
end;
$$;

create function public.catalog_candidates(p_query text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'admin only'; end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
  select l.id,l.title,l.franchise_name,l.character,l.goods_type,l.photos,l.price,s.nickname,
   md5(to_jsonb(l)::text) as version
  from public.listings l join public.sellers s on s.id=l.seller_id
  where l.product_id is null and not l.is_set and l.removed_at is null and l.status='active' and l.quantity>0
   and (coalesce(trim(p_query),'')='' or position(lower(trim(p_query)) in lower(coalesce(l.title,'')||' '||l.franchise_name||' '||coalesce(l.character,'')))>0)
  order by l.created_at desc,l.id limit 100
 ) q),'[]'::jsonb);
end;
$$;

create function public.link_catalog_listings(p_product text,p_selection jsonb,p_reason text) returns integer
language plpgsql security definer set search_path='' as $$
declare product public.products; listing public.listings; selected jsonb; ids uuid[]; genre text;
begin
 if not public.is_admin() then raise exception 'admin only'; end if;
 if p_selection is null or jsonb_typeof(p_selection)<>'array' or jsonb_array_length(p_selection) not between 1 and 50 then raise exception 'invalid selection'; end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 2000 then raise exception 'reason required'; end if;
 select * into product from public.products where id=p_product and status='approved' and length(trim(photo))>0 for update;
 if not found then raise exception 'catalog unavailable'; end if;
 select name into genre from public.franchises where id=product.franchise_id;
 select array_agg((e->>'id')::uuid) into ids from jsonb_array_elements(p_selection) e;
 if cardinality(ids)<>(select count(distinct x) from unnest(ids) x) then raise exception 'duplicate selection'; end if;
 perform 1 from public.listings where id=any(ids) order by id for update;
 for selected in select * from jsonb_array_elements(p_selection) loop
  select * into listing from public.listings where id=(selected->>'id')::uuid;
  if not found or listing.product_id is not null or listing.is_set or listing.removed_at is not null or listing.status<>'active' or listing.quantity<=0
   or selected->>'version' is distinct from md5(to_jsonb(listing)::text) then raise exception 'listing changed; reload'; end if;
  if listing.franchise_name<>genre or listing.goods_type<>product.type
   or (nullif(trim(listing.character),'') is not null and listing.character is distinct from product.character) then raise exception 'classification mismatch'; end if;
 end loop;
 foreach listing.id in array ids loop
  perform public.moderate_listing(listing.id,'classify',p_reason,p_product);
 end loop;
 return cardinality(ids);
end;
$$;

revoke all on function public.save_catalog_product(text,text,text,text,text,text,text,text,text,text,text,boolean) from public,anon;
revoke all on function public.catalog_candidates(text) from public,anon;
revoke all on function public.link_catalog_listings(text,jsonb,text) from public,anon;
grant execute on function public.save_catalog_product(text,text,text,text,text,text,text,text,text,text,text,boolean) to authenticated;
grant execute on function public.catalog_candidates(text) to authenticated;
grant execute on function public.link_catalog_listings(text,jsonb,text) to authenticated;

create function public.search_catalog(p_query text) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
  select p.id,p.franchise_id,p.name,p.type,p.character,p.series,p.photo,p.status,p.aliases,
   p.catalog_code,p.original_name,p.variant,p.source_url,
   (select count(*) from public.listings l where l.product_id=p.id and l.status='active' and l.quantity>0 and not l.is_set and l.removed_at is null) as listing_count,
   (select min(l.price) from public.listings l where l.product_id=p.id and l.status='active' and l.quantity>0 and not l.is_set and l.removed_at is null) as min_price
  from public.products p join public.franchises f on f.id=p.franchise_id
  where p.status='approved' and length(trim(p.photo))>0 and length(trim(p_query)) between 1 and 100
   and not exists(select 1 from regexp_split_to_table(lower(trim(p_query)),'\s+') word
    where position(word in lower(concat_ws(' ',p.name,p.original_name,p.catalog_code,p.series,p.character,p.variant,array_to_string(p.aliases,' '),f.name)))=0)
  order by listing_count desc,p.name,p.id limit 40
 ) q;
$$;
revoke all on function public.search_catalog(text) from public;
grant execute on function public.search_catalog(text) to anon,authenticated;
commit;
