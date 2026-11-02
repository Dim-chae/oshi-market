---
description: "운영·예비 도메인의 HTTP 요청을 HTTPS로 전환하고 1일 HSTS를 제공하는 앱 배포 규칙과 적용 범위 결정."
---

# ADR-018 — 운영 도메인 HTTPS 전환

상태: 채택 (2026-11-03)

## 배경

운영 확인에서 `http://oshi.market`과 HTTPS 모두 200으로 본문을 제공했다. 연결된 Cloudflare 계정에서 해당 zone이 조회되지 않아 도메인 관리 설정의 변경 권한을 확인할 수 없었다.

## 결정

기존 Next/OpenNext 구조를 유지하고 `next.config.ts`에서 정확한 운영·예비 host와 Cloudflare의 `x-forwarded-proto: http`를 확인해 HTTPS로 308 전환한다. 경로·쿼리와 POST 방식은 유지한다. HTTPS에는 `Strict-Transport-Security: max-age=86400`을 제공한다. 현재 계약은 [SPEC](SPEC.md#https-연결)에 둔다.

## 대안과 근거

- Cloudflare Always Use HTTPS: 관리 권한과 전체 하위 호스트의 HTTPS 지원을 확인한 뒤 선택할 수 있다. 현재 계정에서 조회되지 않은 zone을 추정해 수정하지 않는다.
- 별도 Worker 래퍼: 생성된 OpenNext 진입점과 타입·배포 경로를 추가로 관리해야 해 채택하지 않는다.
- 원본 서버 접속 프로토콜로 판단: 프록시 환경에서 루프를 만들 수 있어 사용하지 않는다. Cloudflare는 방문자 프로토콜에 맞게 전달 헤더를 설정하고 클라이언트가 보낸 다른 값은 덮어쓴다. [공식 헤더 안내](https://developers.cloudflare.com/fundamentals/reference/http-headers/#x-forwarded-proto) 참고.

## 결과와 한계

운영 도메인과 예비 Worker 도메인만 대상으로 하며 로컬·다른 host는 이 규칙의 대상이 아니다. 하위 도메인의 인증서를 확인하지 않았으므로 HSTS의 `includeSubDomains`·preload는 설정하지 않는다. HTTP와 HTTPS의 브라우저 저장소는 별개라 기존 HTTP 이용자는 재로그인이 필요할 수 있다. 첫 HTTP 요청 자체의 내용을 암호화하는 기능은 아니며 새 링크·콜백은 계속 HTTPS를 사용한다. HSTS를 중단해도 기존 브라우저의 정책은 최대 1일 남을 수 있다.

운영 검증은 실제 HTTP 응답의 308·Location과 HTTPS 200·HSTS·비순환, 경로·검색어 보존을 확인한다. POST 보존은 더미 입력의 로컬 회귀 검사로 확인하며 운영 결제·주문 API에 검증 요청을 보내지 않는다. 일반 Next 검사와 OpenNext 변환 후 로컬 Worker 검사를 구분한다.
