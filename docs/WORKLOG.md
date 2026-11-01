---
description: "오시마켓 작업별 구현 결과, 실제 수행한 로컬 검증, 운영 적용과 남은 한계 기록."
---

# 작업 기록

## 2026-11-01 — 판매 수요 표시·운영자 중재·자동 배포 설정

목적: 판매자가 상품별 위시 수를 보고 등록할 수 있게 하고, 운영자 확인에 머문 클레임의 중재 경로와 검사 후 배포 절차를 추가했다.

결과:

- 판매 등록·수정의 카탈로그 후보에 위시 수 표시. 집계 실패 시 상품 선택 유지.
- 운영자 클레임 조회·반품 진행·기각, 사유와 이력 보존, 양쪽 알림. 권한 확인 실패·로그아웃·비운영자 상태 구분.
- `main` 검사 통과 후 Workers 배포, PR 검사 전용 워크플로. 배포 자격증명은 배포 단계에만 전달.

현재 계약은 [SPEC](SPEC.md), 중재 권한과 상태 전이는 [ADR-001](ADR-001-admin-claims.md), 배포·테스트 절차는 [README](../README.md)에서 관리한다.

로컬 검증:

| 수행 항목 | 결과 |
| --- | --- |
| `npx tsc --noEmit` | 통과 |
| `npm run lint -- --format json` | 오류 0, 경고 10(React effect·렌더 시각 관련 규칙 등) |
| `npm test` | 설정·배포 조건 테스트 4개 통과 |
| `npm run test:db` | 격리된 PostgreSQL에서 7개 통과. 권한·입력 검증·상태 전이·알림·이력 변경 차단·동시 중재 포함 |
| `npm run test:ui` | 로컬 Supabase 대역과 기존 Chromium 실행 경로로 모바일·데스크톱 10개 통과 |
| 화면 확인 | 두 화면 크기의 판매 후보·클레임 화면 스크린샷 확인. 운영자 화면 가로 넘침 없음 |
| `npx opennextjs-cloudflare build` | `NODE_OPTIONS=--max-old-space-size=2048`로 통과, Worker 생성. 의존성 번들의 `-0` 비교 경고 2개 |
| `git diff --check` 및 문서 검사 | 공백 오류 없음. 변경 문서 description과 로컬 링크 확인 |

운영 적용과 한계:

- [037 마이그레이션](../supabase/037_admin_claims.sql)은 운영 DB 미적용. DB 테스트는 최소 인증·주문 fixture에 기존 024와 새 037을 적용한 결과다.
- GitHub `production` 환경 Variables·Secrets 등록, 원격 push 및 Actions 실행, 실제 Workers 배포는 수행하지 않았다. [활성화 순서](../README.md#deploy-on-cloudflare-workers)를 따른다.
- 실제 결제·송금·환불은 실행하지 않는다. 기존 반품·구매확정 흐름을 유지한다.

## 2026-11-02 — 운영 DB 적용과 Worker 배포

목적: 앞선 구현을 운영 DB와 기존 `oshi-market` Worker에 반영하고 자동 배포에 필요한 GitHub 설정을 진행했다.

- Supabase 운영 프로젝트에 037을 트랜잭션으로 적용했다. 처리 이력 테이블·함수 생성, RLS 활성화, 익명 함수 실행 차단, 인증 사용자의 이력 직접 입력·수정·삭제 차단을 확인했다.
- 운영 REST API의 익명 `admin_claims` 호출이 `42501`로 거부됨을 확인했다.
- GitHub `production` 환경, 공개 Supabase Variables 2개, `CLOUDFLARE_ACCOUNT_ID` Secret을 등록했다. 자동 배포용 `CLOUDFLARE_API_TOKEN` 등록은 사용자 진행 대기 중이다. OAuth 로그인에는 API 토큰 생성 권한이 없어 대신 생성하지 않았다.
- 기존 Worker의 호환성 날짜·플래그·ASSETS 바인딩과 `oshi.market` 도메인을 조회해 저장소 설정과 일치함을 확인했다.
- 기존 OpenNext 빌드 산출물로 Wrangler dry-run 통과 후 Worker를 배포했다. 버전: `2245cd6f-ea54-4c70-b87d-a6ac04074583`. 주소: https://oshi.market, https://oshi-market.oshi-market.workers.dev.
- 운영 사이트 `/`, `/sell`, `/admin`의 HTTP 200과 앱 HTML을 확인했다. 헤드리스 Chromium에서 비로그인 `/admin`의 접근 차단 문구도 확인했다.

원격 `main` push 완료. [첫 Actions 실행](https://github.com/Dim-chae/oshi-market/actions/runs/41320027045)은 타입·린트·설정·DB 검사를 통과했으나 `ubuntu-latest`의 Ubuntu 26 전환으로 Playwright 1.56.1 브라우저 설치가 실패했다. 러너를 지원되는 Ubuntu 24.04로 고정하고 회귀 테스트를 추가했다. 로컬 설정 테스트 5개와 타입 검사를 통과했다.

[수정 후 Actions 실행](https://github.com/Dim-chae/oshi-market/actions/runs/41320266713)은 타입·린트·설정 테스트 5개·DB 테스트 7개·모바일/데스크톱 UI 테스트 10개를 모두 통과했다. 배포 작업도 OpenNext 빌드를 완료했으나 `CLOUDFLARE_API_TOKEN` 미등록으로 Wrangler 인증 단계에서 실패했다. 토큰 등록 후 이 실행의 실패 작업을 재실행하면 된다. 앞서 로컬 OAuth로 배포한 운영 버전에는 영향이 없다.

실제 결제·환불·클레임 상태 변경 테스트는 운영 데이터에 수행하지 않았다.

## 2026-11-02 — GitHub 자동 배포 활성화 완료

사용자가 `production` 환경에 `CLOUDFLARE_API_TOKEN`을 등록한 뒤 [동일 Actions 실행](https://github.com/Dim-chae/oshi-market/actions/runs/41320266713)의 실패 작업만 재실행했다. 기존에 통과한 검사 결과를 유지하고 배포 작업의 빌드·업로드·도메인 반영이 모두 성공했다. 토큰 값은 조회하거나 저장하지 않았다.

- 배포 버전: `3e90767a-98b6-4922-ba93-10ad8958d1cd`
- 운영 사이트 `/`, `/sell`, `/admin`의 HTTP 200과 앱 HTML 확인
- 헤드리스 Chromium에서 비로그인 `/admin` 접근 차단 확인
- [SPEC](SPEC.md)과 인수인계 문서의 활성화 대기 상태를 완료로 갱신

이제 일반 `main` push에 검사 후 자동 배포가 연결된다. 문서 완료 기록 커밋에는 `[skip ci]`를 사용해 같은 코드의 검사·배포를 반복하지 않았다. 기존에 노출된 토큰의 폐기는 교체 대상을 확인한 뒤 별도로 진행해야 한다.
