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
