begin;

create function public.search_listing_feed(p_query text,p_order text default 'newest',p_limit integer default 120)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(q.item order by q.rank),'[]'::jsonb) from (
  select to_jsonb(l) || jsonb_build_object('products',case when p.id is null then null else jsonb_build_object('name',p.name) end) as item,
   row_number() over (order by
    case when p_order='price-asc' then l.price end asc,
    case when p_order='price-desc' then l.price end desc,
    l.created_at desc,l.id asc) as rank
  from public.listings l left join public.products p on p.id=l.product_id
  where l.status='active' and l.quantity>0 and l.removed_at is null
   and length(trim(p_query)) between 1 and 200
   and not exists(select 1 from regexp_split_to_table(lower(trim(p_query)),'\s+') word
    where position(word in lower(concat_ws(' ',coalesce(p.name,l.title,''),l.character,l.franchise_name)))=0)
  order by case when p_order='price-asc' then l.price end asc,
   case when p_order='price-desc' then l.price end desc,
   l.created_at desc,l.id asc
  limit greatest(1,least(coalesce(p_limit,120),120))
 ) q;
$$;
revoke all on function public.search_listing_feed(text,text,integer) from public;
grant execute on function public.search_listing_feed(text,text,integer) to anon,authenticated;
commit;
