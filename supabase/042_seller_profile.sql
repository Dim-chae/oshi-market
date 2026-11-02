-- Public profile genres are separate from recommendation interests.
create function public.valid_profile_genres(tags text[])
returns boolean language sql immutable set search_path = '' as $$
  select cardinality(tags) <= 10
    and coalesce(array_ndims(tags), 1) = 1
    and not exists (
      select 1 from unnest(tags) tag
      where tag is null or char_length(tag) not between 1 and 40
        or tag <> btrim(tag) or tag ~ '[[:cntrl:]]'
    )
    and cardinality(tags) = (select count(distinct lower(tag)) from unnest(tags) tag)
$$;

alter table public.sellers
  add column bio text not null default '' check (char_length(bio) <= 500),
  add column profile_genres text[] not null default '{}' check (public.valid_profile_genres(profile_genres));

comment on column public.sellers.bio is 'Public seller introduction, up to 500 characters';
comment on column public.sellers.profile_genres is 'Public profile labels; independent of recommendation interests';
