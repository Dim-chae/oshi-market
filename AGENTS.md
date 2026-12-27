---
description: "오시마켓 문자인증·직접 이체 베타·거래 신고 정지 개발 인수인계: 공통 탐색·즉시 필터·개별 매물 장터·카탈로그 베타, 실행·배포, DB 변경, 화면·문구 규칙, 신고 운영과 출시 준비 작업."
---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 오시마켓 — 에이전트 인수인계 (2026-11-12 기준)

이 저장소에서 일하는 AI 에이전트(Codex 등)를 위한 인수인계 문서다.
기획·결정 사항의 원본은 `docs/SPEC.md`. 작업 전에 SPEC.md를 먼저 읽고, 결정이 바뀌면 SPEC.md도 같이 고친다. `CLAUDE.md`에도 같은 규칙이 있다.

## 1. 무엇인가

- 덕후(오타쿠) 굿즈 중고거래 웹서비스. 같은 상품 매물을 모아 시세 비교, 상태 등급, 안전결제(지금은 테스트), 위시리스트("N명이 찾는 중")
- 주소: https://oshi.market (예비: https://oshi-market.oshi-market.workers.dev)
- 저장소: github.com/Dim-chae/oshi-market (private, `main`)
- 단계: 실사용자 테스트 전 MVP. 실결제 없음. 예시 매물은 사진 없는 회색 자리표시

## 2. 스택

- Next.js 16.4.2 (App Router) + React 19.1 + Tailwind v4 + TypeScript
- Supabase (Postgres·Auth·Storage), 프로젝트 ref `bagxwxvpzxepsdsrdvoi`
- Cloudflare Workers 배포: OpenNext `@opennextjs/cloudflare` 1.20.12, wrangler 4.151.1 (`wrangler.jsonc`, `open-next.config.ts`)
- 패키지는 나온 지 2주 넘은 버전으로 `--save-exact` 고정

## 3. 실행 · 배포

- 사용자 지침(2026-11-12): 별도로 배포하지 말라는 요청이 없으면 구현·검사 후 기존 자동 배포 경로로 운영 배포와 실제 화면 확인까지 진행한다. 이를 위한 main 커밋·push를 포함하며 배포 여부를 다시 묻지 않는다. 현재 요청에 명시된 실행 제한이나 배포 금지는 따른다. 명시적 배포 요청과 실행 설정이 충돌하면 실제 지침을 확인하고 충돌 내용을 구체적으로 알린다.

```bash
npm install
npm run dev          # http://localhost:3000
npx tsc --noEmit     # 커밋 전 필수
npm run lint         # 기존 경고 17개(react-hooks set-state-in-effect 등)는 알고 둔 것. 에러 0이면 통과
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npm run deploy
```

- `.env.local`(gitignore): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. 둘 다 공개용 값
- 비밀 값(Cloudflare 토큰·계정 ID, Supabase 개인 접근 토큰)은 저장소·파일에 넣지 않는다. 필요하면 사용자에게 받아 그 명령에서만 쓴다
- CI 설정: `.github/workflows/deploy.yml`. Ubuntu 24.04·Node 22에서 `main` 검사 통과 후 Workers 배포, PR은 검사만. Repository Variables·Secrets를 사용하며 GitHub Environment에 의존하지 않음. 2026-11-02 새 Repository 설정으로 원격 검사·빌드·배포 성공 확인. 운영 설정은 `README.md`, 실행 기록은 `docs/WORKLOG.md` 참고

## 4. DB 변경 규칙

- 변경은 `supabase/NNN_설명.sql` 새 파일로. 실행한 파일은 고치지 않는다. 운영 DB는 043(`direct_payment_stages`)까지와 독립 변경 045·046(`friendly_nicknames`·`nickname_capacity`, 2026-11-02 신규 가입 닉네임 20,000개와 빈 조합 우선 발급)를 적용했다. 047·048(테스트 PG 세션·환불)과 049(카탈로그 관리)도 적용했다. 049 적용·상품 탐색 앱 배포 확인일은 2026-11-02다. 050(전체 매물 검색)도 운영 적용·앱 배포·공개 검색 검증을 완료했다(2026-11-02). 검색 계약·적용 절차는 [매물 검색](docs/SEARCH.md) 참고. 044(`trade_verification`)는 인증업체 연동 전으로 미적용이다. 적용·배포 상태는 `docs/WORKLOG.md` 참고
- 실행: Supabase SQL Editor 또는 Management API (`POST https://api.supabase.com/v1/projects/bagxwxvpzxepsdsrdvoi/database/query`, Bearer 개인 토큰)
- 테스트는 `begin; ... rollback;`. 사용자 흉내: `select set_config('request.jwt.claims', '{"sub":"<uuid>","role":"authenticated"}', true); set local role authenticated;`
- 판매자 공개 프로필 042 운영 DB 적용·앱 배포 완료(2026-11-02). 계약은 `docs/SPEC.md`의 판매자 페이지, 검증은 `docs/WORKLOG.md` 참고
- 051·052(탈퇴 승인·매체 정리 확인)·053(판매글 신고)도 운영 DB 적용·권한 재확인·앱 배포 완료(2026-11-03). 신고 계약은 [신고 운영](docs/REPORTING.md), HTTPS 전환은 [SPEC](docs/SPEC.md#https-연결), 실제 적용 근거는 WORKLOG 참고. 044는 계속 미적용이다.
- 055(사진 제공 참여 설정) 운영 DB 적용·권한 확인·앱 배포 완료(2026-11-04). 첫 신규 매물 저장 후 계정별 한 번 안내하고 MY에서 변경하며 판매 폼에는 상태를 상시 표시하지 않는다. 계약·운영 범위는 [사진 제공 설정](docs/PHOTO-CONTRIBUTION.md), 근거는 WORKLOG 참고. 별도 054 최근 거래가는 이번 적용에 포함하지 않았다.
- 056(알림 옵션)·057(장바구니 묶음 주문·응답 유실 복구)은 관리 토큰 교체 후 운영 DB 적용·권한 재검증·앱 배포 완료(2026-11-11). 로그인·비밀번호 복구·조회 오류 처리 등 기존 미배포 변경도 함께 반영했다. 근거는 [WORKLOG](docs/WORKLOG.md), 출시 공백은 [LAUNCH](docs/LAUNCH.md) 참고. 인증 제한 044·실결제 활성화·계좌 직거래 베타 전환은 포함하지 않는다.
- 058(신규 안전결제 생성 차단)·059(직접 이체 클레임 환불 수령 확인)·060(057 요청 이력의 탈퇴 차단 정책/트리거 보완)도 운영 DB·앱 반영 완료(2026-11-11). 기존 057 테이블 때문에 060을 탈퇴 전체 검사 전에 준비하며 검사를 완화하지 않는다. 신규 주문은 직접 이체 테스트만 지원한다. 실제 송금 허용·본인/계좌 인증 연동·베타 전체 공개는 별도 완료 조건이 남아 있다. [WORKLOG](docs/WORKLOG.md)·[CLAIMS](docs/CLAIMS.md) 참고.
- 061(휴대폰 문자 인증)·062(실제 입금자명·이름 불일치 사유)·063(거래 신고 즉시 계정·계좌 신규 거래 제한) 운영 DB 적용·앱 배포·공개 화면/익명 권한 확인 완료(2026-11-12). SMS 공급자 키·발신번호는 미등록이며 실제 송금 금지를 유지한다. 첫 주문·판매 등록·계좌 등록은 SMS 인증을 요구하고 테스트 인증은 운영 자격을 주지 않는다. 044는 계속 미적용이다. [인증 운영](docs/IDENTITY-VERIFICATION.md)·[신고 운영](docs/REPORTING.md)·[WORKLOG](docs/WORKLOG.md) 참고.
- 064(문자 인증 테이블 3개의 탈퇴 차단 정책)는 061 적용 뒤 누락된 `withdrawal_access` 정책을 보완한다. 이 누락으로 2026-11-22 main 배포가 탈퇴 보호 점검에서 멈췄다. 배포 workflow는 탈퇴 점검 전에 `scripts/phone-access-setup.mjs`로 064를 적용한다. 새 RLS 테이블을 만들 때는 같은 마이그레이션에 restrictive `withdrawal_access` 정책을 함께 둔다. 운영 적용 여부는 WORKLOG 참고.
- 권한은 RLS. 상태 바꾸기(주문·클레임·후기·상품 승인·운영자 판매글 관리)는 전부 `security definer` 함수로만

## 5. 데이터 모델

- `franchises`(장르, aliases) / `characters`(장르별, aliases): 장르 26개, 오타쿠 장르만 (캐릭터 브랜드·디즈니 X)
- `seller_verifications`: 공개 운영자 인증 표시. 클라이언트는 조회만 가능
- `listing_moderations`: 운영자 판매글 삭제·분류 변경 이력. `admin_listings`·`moderate_listing` 사용. 삭제는 `removed_at`+숨김, 주문 이력 보존·재노출 차단
- `notification_preferences`: 위시 매물 알림·미확인 배지 설정. 거래·운영 알림은 유지
- `withdrawal_requests`: 탈퇴 신청·취소 이력. 계정 자동 삭제 아님. 진행 거래·마지막 운영자 제한. 운영자는 접수 목록 조회
- `genre_requests`: 장르 요청·검토 이력. 본인·운영자만 조회, `request_genre`·`review_genre_request`로만 등록·승인·기존 장르 연결·거절
- `products`(카탈로그): `status` approved/pending, `aliases`, `photo`, `created_by`. 위시리스트의 사용자 요청과 운영자 "카탈로그 추가"는 pending·사진 필수, 운영자가 승인/합치기/거절. 판매 등록에서는 별도 상품 요청 없이 자유 매물 등록, 운영자가 나중에 정확한 상품으로 연결. 별도 `/catalog` 베타에서 승인 상품을 집계하고 일반 장터는 개별 매물로 표시 ([ADR-030](docs/ADR-030-marketplace-catalog-beta.md))
- 카탈로그 049: 상품코드·원문명·옵션·출처, 운영자 `save_catalog_product`·`catalog_candidates`·`link_catalog_listings`, 공개 `search_catalog`. 동일 상품 일괄 연결은 명시적 선택·변경 감지·단일 트랜잭션이며 기존 판매글 이력·알림 유지. 운영 절차는 [카탈로그 운영](docs/CATALOG.md) 참고
- `listings`(매물): product_id 또는 title, franchise_name, character, goods_type(10종), body_grade/box_grade/sealed, photos[], ship_methods(normal/half), ship_fees, quantity, is_set·set_*, status(active/reserved/sold/hidden)
- `sellers`(사용자 = 판매자 겸 구매자, 가입 시 자동 생성, 닉네임은 빈 단어 조합 우선, 20,000개 전체 소진 시 숫자 접미사): ship_fees, store_chains, free_shipping_over, bundle_*, interests, avatar_url, bio, profile_genres(공개 장르, interests와 별도)
- `orders`, `order_items`, `seller_bank`, `claims`, `reviews`, `notifications`(order_id 또는 listing_id), `wishes`(product_id 또는 keyword), `admins`
- 함수: `place_order`, `respond_order`, `request_ship_change`, `answer_ship_change`, `ship_order`, `complete_order`, `expire_orders`(pg_cron 10분), `file_claim`·`respond_claim`·`answer_refund`·`ship_return`·`confirm_return`·`withdraw_claim`, `write_review`, `seller_reviews`, `seller_completed_count`, `product_wish_counts`, `approve_product`·`merge_product`·`reject_product`, `is_admin`
- 트리거: 주문 상태 변경 → 상대방 알림, 새 매물 → 위시한 사람 알림

## 6. 화면 (src/app)

- 공통 탐색: 카테고리와 동급 매물/카탈로그 탭. 장르를 고른 뒤 캐릭터 선택, 페이지 데이터에서 즉시 필터. [탐색 화면](docs/DISCOVERY.md)·[ADR-031](docs/ADR-031-discovery-navigation.md) 참고. 운영 적용은 WORKLOG에서 확인한다.
- `/` 홈: 공통 탐색·안내 배너·주요 굿즈 종류 바로가기 뒤에 개별 추천 매물 10개·모든 장르 최근 등록 매물 60개. 장르 칩은 추천만 필터 (`HomeFeed`, `ListingCard`)
- `/search` 첫 화면은 최근 검색어·장르 탐색·카탈로그 베타 진입. 검색어 입력 후 개별 매물 결과·정렬 표시 (단어 순서 무관, 장르·캐릭터 이름이면 `/browse`로)
- `/browse`(매물 분류 필터), `/catalog`(승인 상품 전용 카탈로그 베타), `/products/[id]`(가격 비교·위시·"N명이 찾는 중"), `/group`(같은 이름 자유 매물)
- `/listings/[id]`(넓은 화면 2단), `/listings/[id]/edit`, `/sellers/[id]`(소개·공개 장르·평점·후기, 본인 프로필 설정은 `/me?v=profile`)
- `/sell` 판매 등록 (탭바 없는 전체 화면)
- `/cart`, `/checkout`, `/orders`(`?tab=sell`이면 판매내역), `/orders/[id]`(수락·송장·구매확정·클레임·후기)
- `/me` MY (`?v=profile|shipping|bank|listings|wish`), `/me/notifications`(알림 설정), `/me/withdraw`(탈퇴 신청), `/notifications`, `/admin`(상품·장르 요청, 클레임, 판매글 관리)
- 데이터 함수는 `src/lib/data.ts` (`getMarketplaceListings`는 홈·검색·장르의 개별 매물, `getItemCatalog`는 별도 카탈로그 집계, `getFeed`는 판매자·빈 장바구니 목록, `getFranchises`는 서버 메모리 5분 캐시). 기존 상품·자유 매물 비교 주소를 보존한다. [ADR-030](docs/ADR-030-marketplace-catalog-beta.md) 참고. 2026-11-12 분리 변경은 원격 검사·운영 배포·모바일/PC 확인을 완료했다. 실제 적용 근거는 WORKLOG에서 확인한다.
- md(768px) 이상: `DesktopHeader` + max-w-5xl 본문, 하단 `TabBar` 숨김

## 7. 꼭 지킬 규칙

- 화면 문구는 명사형으로 짧게. "~해요/~어요" 설명 문구 금지, 확인창은 질문 제목만, 입력칸 "예: ..." 금지
- 부연설명 라벨 금지: 검색창·버튼·탭·정렬의 뜻을 되풀이하거나 조회 건수 제한·계산 기준 같은 내부 동작을 설명하는 문구를 화면에 덧붙이지 않는다. 필요한 입력 라벨·접근성 이름·오류·사용자 판단에 필수인 거래 조건만 유지한다. 세부 기준은 [SPEC 핵심 원칙](docs/SPEC.md#핵심-원칙) 참고.
- 디자인: Noto Sans KR 하나, 각진 모서리(4px), 그림자 없음, 버튼·선택은 검정(accent), 포인트색(point #e8384f)은 할 일·오류·배지에만. 칩은 테두리형, 단일 선택은 회색 트랙 세그먼트, 다중 선택은 체크박스 줄. 색·글자 크기 토큰과 선택 상태(굵기 고정)·카드 규칙은 [디자인 토큰](docs/DESIGN.md)
- 모바일 먼저, 넓은 화면도 확인. 참고 앱은 번개장터·당근 (구조만 참고, 그대로 베끼지 않음)
- 상품명·장르 정보를 지어내지 않는다. 실제 상품명은 확인된 것만. 토벌수첩(tobeol.com)은 참고만, 긁지 않음
- 화면 확인: 로컬 `next dev` + 헤드리스 Chrome 스크린샷. 판매·MY는 로그인 필요

## 8. 운영 정보

- 운영자: `admins` 테이블 (사용자 지정 계정 확인 완료). 인증 표시는 `seller_verifications`로 별도 관리
- 예시 판매자 3명은 `sellers.user_id` null (id `00000000-0000-0000-0000-00000000000{1,2,3}`)
- Supabase Auth Site URL/Redirect URL: oshi.market (+ workers.dev)
- 로그인: 이메일·비밀번호(가입 확인·비밀번호 재설정 메일, 커스텀 SMTP 없음) + 구글·카카오 OAuth 버튼. 공급자 설정·실제 계정 검증은 별도 필요: `docs/SOCIAL-LOGIN.md`

## 9. 다음 할 일 (자세한 건 SPEC.md)

출시 우선순위·완료 조건은 [출시 준비](docs/LAUNCH.md) 참고. 판매글 신고는 053·[신고 운영](docs/REPORTING.md) 기준이며 실제 DB 적용·배포 상태는 WORKLOG에서 확인한다.

2026-11-11부터 [ADR-027](docs/ADR-027-direct-trade-beta.md)의 계좌 직거래 베타를 우선한다. 전체 순서·담당·공개 조건은 [LAUNCH](docs/LAUNCH.md#계좌-직거래-베타-전환-순서)가 원본이다. 신규 안전결제 제거가 실제 송금 허용을 뜻하지 않는다.

1. 베타는 [ADR-032](docs/ADR-032-phone-beta.md)의 휴대폰 문자 소지 인증을 우선한다. 첫 주문·판매 등록·계좌 등록에 요구하며 MY에서 사전 인증할 수 있다. SOLAPI 가입·발신번호 등록·충전·서버 키 설정과 실제 수신·거래 리허설이 남아 있다. PASS 등 실명 본인인증·계좌 명의 검증은 후속 범위이며 044를 그대로 적용하지 않는다. [인증 운영](docs/IDENTITY-VERIFICATION.md) 참고
2. 입금 후 취소·미발송/미입금 다툼·반품 조건/비용·환불 계좌 합의, 비공개 증빙·양쪽 소명·운영자 이력·재검토. 현재 클레임 범위는 [CLAIMS](docs/CLAIMS.md) 참고
3. 최종 정책·필수/선택 가입 동의·연령·연락처·위탁/이전·보존/파기 확정과 서버 기록. 형식적 동의나 임의의 법정 기간을 먼저 적용하지 않는다
4. 실제 이메일·카카오 가입/복구와 주문·분쟁의 외부 알림 전달·재시도 확인. 문의 메일함은 검증됐지만 로그인 SMTP·거래 발송과 별개다
5. 치이카와 실제 판매자·재고·사진 권리 확인, 예시 매물 분리, 홍보 이벤트 조건 준비. 카탈로그 사진 전체 확보나 중복 상품 합치기는 초기 공개 선행 조건이 아니다
6. 과거 노출 토큰 폐기 여부·관리자 접근·남용 제한·DB/Storage 복원·장애 알림·실계정 거래 리허설. 완료 전 테스트/실제 송금 금지 유지
7. PG·안전결제·플랫폼 정산·지급, 자동 구매확정·클레임 마감, 고급 카탈로그·검색 성능은 별도 결정과 정책/외부 검증 뒤 진행한다. [PAYMENTS](docs/PAYMENTS.md) 참고
