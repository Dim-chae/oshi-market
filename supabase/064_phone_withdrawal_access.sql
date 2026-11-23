begin;

-- 061 문자 인증 테이블에 다른 RLS 테이블과 같은 탈퇴 계정 차단 정책을 둔다.
create policy withdrawal_access on public.phone_verifications as restrictive to authenticated using ((select public.withdrawal_access_allowed()));
create policy withdrawal_access on public.phone_challenges as restrictive to authenticated using ((select public.withdrawal_access_allowed()));
create policy withdrawal_access on public.phone_send_limits as restrictive to authenticated using ((select public.withdrawal_access_allowed()));

commit;
