# 오시마켓

작업 전에 `docs/SPEC.md`를 읽고 그 결정을 따른다. 기획이 바뀌거나 기능을 더하면 SPEC.md도 같이 고친다.

- 화면 문구는 편한 해요체, 짧게. UI로 알 수 있는 건 설명 문구 안 붙임
- DB 변경은 `supabase/NNN_설명.sql` 새 파일로. 이미 실행한 파일은 고치지 않는다
- 비밀 키(service_role, 개인 접근 토큰)는 저장소에 넣지 않는다. publishable key만 `.env.local`
- 배포: `vercel deploy --prod` (NEXT_PUBLIC_SUPABASE_* 를 build-env로 넘김)
