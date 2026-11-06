begin;
alter table public.notification_preferences
  add column review_alerts boolean not null default true,
  add column product_request_alerts boolean not null default true,
  add column genre_request_alerts boolean not null default true;

create or replace function public.filter_optional_notification() returns trigger
language plpgsql security definer set search_path='' as $$
declare preferences public.notification_preferences;
begin
  select * into preferences from public.notification_preferences where user_id=new.user_id;
  if not found then return new; end if;
  if (new.title='위시 매물 등록' and not preferences.wish_alerts)
    or (new.title='새 후기' and not preferences.review_alerts)
    or (new.title in ('상품 등록 완료','상품 등록 요청 반려') and not preferences.product_request_alerts)
    or (new.title in ('장르 등록 완료','장르 등록 요청 거절') and not preferences.genre_request_alerts)
  then return null; end if;
  return new;
end;
$$;
commit;
