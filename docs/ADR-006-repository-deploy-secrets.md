---
description: "GitHub Free의 프라이빗 저장소에서도 자동 배포하도록 Environment 대신 Repository Secrets·Variables를 사용하는 결정."
---

# ADR-006: 저장소 범위 배포 설정

- 상태: 채택
- 날짜: 2026-11-02

## 배경

기존 배포는 GitHub `production` Environment의 Secrets·Variables를 사용한다. 사용자가 저장소 비공개 전환을 준비하고 있으며 GitHub Free에서는 프라이빗 저장소의 Environment 기능을 사용할 수 없다.

## 결정

배포 작업의 `environment: production`을 제거한다. Cloudflare 자격증명은 Repository Secrets, Supabase 공개 설정은 Repository Variables에서 읽는다. 검사 성공·`main` 브랜치·PR 배포 금지 조건과 Cloudflare 자격증명의 배포 단계 한정 전달은 유지한다.

## 대안과 근거

- GitHub Pro로 전환: Environment를 유지할 수 있지만 유료 플랜을 전제로 하므로 이번 방식으로 선택하지 않는다.
- 로컬 직접 배포: 운영 계정 인증에 의존하며 기존 검사·배포 흐름을 벗어나므로 채택하지 않는다.

## 결과

GitHub Free의 프라이빗 저장소에서도 Actions 사용량 한도 내에서 자동 배포가 가능하다. Environment의 승인·브랜치 보호 규칙은 더 이상 적용되지 않는다. 저장소 Secrets는 권한 있는 다른 워크플로에서도 참조할 수 있으므로 워크플로 수정 권한을 신뢰할 수 있는 사용자에게만 부여해야 한다.

4개 설정을 저장소 범위에 먼저 등록하고 새 설정으로 배포가 성공한 뒤 비공개 전환한다. 토큰을 새로 발급했다면 배포 확인 후 이전 토큰을 폐기한다. 저장소 공개 여부 변경과 토큰 폐기는 이 코드 변경에 포함하지 않는다.

[운영 설정](../README.md#deploy-on-cloudflare-workers), [GitHub Environment 지원 범위](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
