# 오시마켓

작업 전에 `docs/SPEC.md`를 읽고 그 결정을 따른다. 기획이 바뀌거나 기능을 더하면 SPEC.md도 같이 고친다.

- 화면 문구는 명사형으로 짧게 (예: "주문 완료", "매물 없음"). "~해요/~어요" 설명 문구 금지. 확인창은 제목(질문)만, 본문 없음. 입력칸에 "예: ..." 예시 넣지 않음 (칸 위 라벨이나 필드 이름만)
- 디자인: Noto Sans KR, 각진 모서리(rounded=4px), 카드 그림자·여백 없이 전체 폭, 버튼·선택은 검정(accent), 포인트색(point)은 할 일·오류·세트 배지에만
- DB 변경은 `supabase/NNN_설명.sql` 새 파일로. 이미 실행한 파일은 고치지 않는다
- 비밀 키(service_role, 개인 접근 토큰)는 저장소에 넣지 않는다. publishable key만 `.env.local`
- 배포: Cloudflare Workers (OpenNext). `npm run deploy` (CLOUDFLARE_API_TOKEN·CLOUDFLARE_ACCOUNT_ID 환경변수, 토큰은 사용자에게 받아 그때만 씀). NEXT_PUBLIC_SUPABASE_* 는 빌드 때 `.env.local`에서 읽음
- 패키지 버전은 나온 지 2주 넘은 걸로 고정(--save-exact)
- 저장소: github.com/Dim-chae/oshi-market (private, main). 작업 단위로 커밋하고 push
- 화면은 모바일 먼저. md(768px) 이상은 상단 DesktopHeader + 넓은 본문(max-w-5xl), 하단 TabBar 숨김
