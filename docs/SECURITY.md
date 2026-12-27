---
description: "의존성 보안 업데이트·남은 개발 도구 경고의 영향 범위, 배포 차단 검사와 서버 요청 본문 제한."
---

# 보안 유지보수

대상은 개발·배포 담당자다. 이 문서는 의존성 경고와 요청 본문 제한의 현재 계약이며 전체 보안 감사 완료를 뜻하지 않는다. 실제 검사·운영 적용은 [WORKLOG](WORKLOG.md), 출시 조건은 [LAUNCH](LAUNCH.md)에서 구분한다.

## 의존성 검사와 업데이트

`npm ci` 후 `npm audit --audit-level=high`를 실행한다. GitHub Actions의 검사 작업도 같은 명령을 실행하며 high·critical 경고가 있거나 감사 요청이 실패하면 배포로 넘어가지 않는다. 네트워크 오류도 검사 성공으로 간주하지 않는다. 감사 결과는 조회 시점의 권고 데이터에 따라 달라진다.

| 경로 | 고정한 수정 버전 | 목적 |
|---|---|---|
| `next`, `eslint-config-next` | 16.4.6 | Next.js 16.4.2의 공개 보안 권고 수정 |
| `cross-spawn` | 7.1.2 | Windows 배치 파일 인자 명령 주입 수정, 일반 프로그램명이 아닌 명령의 Windows 명령 주입 수정 |
| `glob`, `@node-minify/core` → `glob` | 14.0.6 | 취소 신호 처리와 glob 경로의 minimatch 경고 수정 |
| `minimatch` | 11.0.10 | 패턴 증폭·escape 처리 수정, 공유 매처 캐시 키 우회 수정 |
| `miniflare@5.20261012.1-beta` → `undici` | 7.30.1 | HTTP 처리·TLS 옵션 관련 보안 수정 |
| `ws` | 8.23.0 | ping/pong 자동 응답으로 인한 메모리 고갈 수정 |
| 직접 사용하는 `yaml` | 2.9.1 | 깊게 중첩된 YAML의 스택 오버플로 수정 |

`package.json`의 exact 버전과 `overrides`로 수정 버전을 고정한다. `cross-spawn` 7.1.0은 2026-11-28 공개된 critical 권고의 수정 버전이어서 2주 대기 원칙보다 배포 차단 해제를 우선했다. 2026-12-27 새 high 권고로 배포가 막혀 `cross-spawn` 7.1.2(2026-11-29 공개)와 `minimatch` 11.0.10(2026-11-30 공개)으로 올렸고 둘 다 2주 대기 원칙을 충족한다. Miniflare 부모는 사전 출시 버전이므로 정확한 버전을 지정한다. 부모 패키지를 업데이트할 때 설치 결과·감사 결과와 `tests/dependency-security.test.mjs`를 확인하고 불필요해진 override를 제거한다.

2026-12-02 현재 `npm audit --audit-level=high`는 통과한다. 전체 `npm audit`에는 OpenNext의 `@node-minify/terser` 경로에서 moderate 경고 1종이 남는다. 수정판 Terser 5.51.3은 확인 시점에 공개된 지 2주가 되지 않아 override하지 않았다. 이 취약점은 입력 소스맵의 `sourcesContent`를 출력 소스맵에 노출할 수 있는 문제다. 배포 빌드가 해당 조건을 사용하는지는 별도로 검증하지 않았으며, high 기준 배포 검사를 우회하거나 감사 결과를 숨기지 않는다.

glob·minimatch 경고의 수정판은 override로 반영했다. 확인한 빌드 코드는 저장소 내부의 고정 경로를 라이브러리 API에 전달하며 사용자 검색어·업로드 내용을 glob 패턴으로 전달하지 않는다. 앱의 `src`와 `scripts`에서 이 라이브러리를 직접 호출하는 경로도 없다. 이번 확인에서 해당 경고가 운영 HTTP 입력으로 이어지는 경로는 찾지 못했다. 개발 도구라는 이유만으로 안전을 보증하거나 경고를 숨기지 않는다.

`npm audit --omit=dev`는 운영 의존성 분류만 검사한다. OpenNext가 배포 번들에 포함시키는 코드나 앱 권한 전체의 안전성을 증명하지 않는다. 원본 권고: [cross-spawn 명령 주입](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), [ws 메모리 고갈](https://github.com/advisories/GHSA-37g9-w4hg-h9qr), [Terser 입력 소스맵 노출](https://github.com/advisories/GHSA-6jpm-p5cq-9q44), [Undici TLS 옵션](https://github.com/advisories/GHSA-2m5v-pch6-74hx), [YAML 중첩](https://github.com/advisories/GHSA-48c2-rrv3-qjmp), [glob 취소 신호](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4), [minimatch 증폭](https://github.com/advisories/GHSA-g3hv-75wg-m249), [cross-spawn Windows 명령 주입](https://github.com/advisories/GHSA-w3gc-668g-rf8f), [minimatch 캐시 키 우회](https://github.com/advisories/GHSA-3924-r96c-gp9w).

## 서버 요청 본문 제한

`readBoundedText`는 실제 수신한 바이트를 스트림으로 누적한다. 한도를 넘으면 읽기를 취소하며 본문 전체를 문자열로 만든 뒤 검사하지 않는다. `Content-Length`가 없거나 실제보다 작아도 바이트 한도를 적용하고, 선언 길이가 한도보다 크면 본문을 읽기 전에 거부한다. 정상 요청의 UTF-8·줄바꿈을 보존해 기존 웹훅 서명 검증에 전달한다.

| 경로 | 본문 한도 | 초과 시 응답 |
|---|---|---|
| `/api/payments` | 65,536바이트 | 기존 안전 오류 409 |
| `/api/payments/refunds` | 1,024바이트 | 기존 안전 오류 409 |
| `/api/admin/withdrawals` | 1,024바이트 | 기존 안전 오류 409 |
| `/api/payments/webhook` | 65,536바이트 | 기존 크기 초과 오류 413 |

브라우저 API의 출처·토큰·권한 검사와 웹훅 서명·중복 검사도 유지한다. 이 제한은 개별 요청의 본문 메모리 사용을 줄이는 조치이며 요청 속도 제한·플랫폼 전체 메모리 한도·공격 트래픽 대응을 대신하지 않는다. 운영자 승인·결제 활성화와 실제 사용자 데이터 변경을 자동 실행하지 않는다.
