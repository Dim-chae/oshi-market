-- 오시마켓 3차: 매물 사진

alter table listings add column photos text[] not null default '{}';

-- 공개 버킷: 사진 URL은 누구나 볼 수 있음. 올리기는 로그인한 사람이 자기 폴더({user id}/...)에만
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "upload own listing photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "delete own listing photos" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
