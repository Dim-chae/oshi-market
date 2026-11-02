begin;
create function public.guard_withdrawal_media_completion() returns trigger
language plpgsql security definer set search_path='' as $$
declare urls text[]; prefix text;
begin
 if new.files_done and not old.files_done then
  if new.status<>'processing' then raise exception 'withdrawal not processing'; end if;
  if exists(select 1 from storage.objects where bucket_id='listing-photos' and split_part(name,'/',1)=new.user_id::text) then
   raise exception 'public uploads remain';
  end if;
  select photo_urls into urls from public.withdrawal_retained_records where request_id=new.id;
  if not found then raise exception 'retention plan missing'; end if;
  prefix:='https://bagxwxvpzxepsdsrdvoi.supabase.co/storage/v1/object/public/listing-photos/'||new.user_id::text||'/';
  if exists(select 1 from (
   select substr(url,length(prefix)+1) as filename from unnest(urls) url where left(url,length(prefix))=prefix
  ) evidence where filename !~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$'
   or not exists(select 1 from storage.objects where bucket_id='withdrawal-retained' and name=new.id::text||'/'||evidence.filename)) then
   raise exception 'private evidence missing or invalid';
  end if;
 end if;
 return new;
end;
$$;
revoke all on function public.guard_withdrawal_media_completion() from public,anon,authenticated;
create trigger withdrawal_media_completion_guard before update on public.withdrawal_requests
for each row execute function public.guard_withdrawal_media_completion();
notify pgrst,'reload schema';
commit;
