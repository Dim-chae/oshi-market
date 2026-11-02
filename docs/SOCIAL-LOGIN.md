---
description: "구글·카카오 로그인 운영 활성화에 필요한 개발자 콘솔, Supabase 리디렉션·공급자 설정과 이메일 없는 카카오 요청 범위와 실제 계정 검증 절차."
---

# 구글·카카오 로그인 활성화

대상: 오시마켓 운영자. 로그인 버튼 구현과 외부 서비스 활성화는 별개다. 아래 설정과 실제 계정 검증을 마쳐야 운영 로그인을 사용할 수 있다.

## 공통 설정

1. Supabase → Authentication → URL Configuration의 Site URL을 `https://oshi.market`으로 유지한다.
2. Redirect URLs에 다음 패턴을 등록한다. `?next=` 쿼리가 포함된 복귀 URL까지 허용해야 한다.
   - `https://oshi.market/login**`
   - `https://oshi-market.oshi-market.workers.dev/login**`
   - 로컬 개발용 `http://localhost:3000/login**`
3. 개발자 콘솔에서 사용할 OAuth 콜백은 아래 주소다. 오시마켓 `/login`은 Supabase 인증 완료 후 돌아올 주소다.

```text
https://bagxwxvpzxepsdsrdvoi.supabase.co/auth/v1/callback
```

공급자 비밀 키는 Supabase 공급자 설정에만 입력한다. 저장소·문서·`NEXT_PUBLIC_*` 변수에 넣지 않는다. 앱에는 기존 Supabase 공개 URL·공개 키 외에 새 환경변수가 필요하지 않다.

## 구글

1. Google Cloud에서 프로젝트를 선택하고 Google Auth Platform의 앱 이름·지원 이메일·대상 사용자·동의 화면을 설정한다. 운영에 필요한 홈페이지·개인정보처리방침 등의 URL도 준비한다.
2. 웹 애플리케이션 OAuth 클라이언트를 생성한다. Authorized JavaScript origins에 `https://oshi.market`을 등록하고 필요한 개발·예비 도메인도 추가한다. Authorized redirect URIs에는 위 Supabase 콜백을 등록한다.
3. Supabase → Authentication → Sign In / Providers → Google에서 Client ID와 Client Secret을 입력하고 활성화한다.
4. Google 앱이 테스트 모드이면 테스트 사용자만 로그인할 수 있다. 일반 공개 전 게시 상태와 Google의 검증 요구사항을 확인한다.

[Supabase 구글 설정 안내](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

## 카카오

1. Kakao Developers에서 앱을 생성하고 웹 플랫폼에 `https://oshi.market`과 필요한 개발·예비 도메인을 등록한다.
2. 카카오 로그인을 활성화하고 Redirect URI에 위 Supabase 콜백을 등록한다.
3. REST API 키와 활성화한 카카오 로그인 Client Secret을 Supabase → Authentication → Sign In / Providers → Kakao에 입력하고 활성화한다. Admin 키·JavaScript 키와 구분한다.
4. 닉네임(`profile_nickname`)·프로필 사진(`profile_image`) 동의항목을 사용 설정한다. 현재 앱은 두 항목만 요청하며 이메일(`account_email`)은 요청하지 않는다. Supabase Kakao 설정의 **Allow users without an email**은 켜 둔다. 이메일 제공을 가입 필수 조건으로 삼지 않는다.
5. 이메일 동의항목의 Biz App 요건과 실제 앱의 사용 가능 항목은 개발자 콘솔에서 확인한다.

### KOE205와 이메일 권한 없음

`KOE205`는 카카오 앱에서 허용하지 않은 동의항목을 요청할 때 발생한다. 이메일 없는 가입 허용 설정은 이메일 요청 범위를 자동 제거하지 않는다. 실제 운영 Supabase에서도 이 설정이 켜진 상태로 기본 요청에 `account_email`이 포함되는 것을 확인했다(2026-11-02).

현재 카카오 요청은 `options.queryParams.scope`를 `profile_nickname profile_image`로 지정한다. 일반 `options.scopes`는 기본 범위에 추가되므로 이메일 제외 용도로 사용하지 않는다. Google과 이메일 매직링크 요청은 변경하지 않는다.

카카오 동의항목을 저장한 뒤 기존 오류 화면 새로고침 대신 오시마켓 로그인 버튼에서 다시 시작한다. 실제 Supabase가 돌려주는 카카오 인가 URL의 `scope`에 두 항목만 있고 `account_email`이 없는지 확인한다. OAuth 공급자 업데이트 시에도 이 조건을 재확인한다. 인가 URL의 상태 값·토큰·비밀 키는 기록하지 않는다.

[카카오 오류 안내](https://developers.kakao.com/docs/ko/kakaologin/trouble-shooting), [Supabase 공급자 구현](https://github.com/supabase/auth/blob/master/internal/api/provider/kakao.go) 참고. 인가 URL의 범위 확인은 실제 계정 로그인 완료 검증과 구분한다.

[Supabase 카카오 설정 안내](https://supabase.com/docs/guides/auth/social-sign-in/auth-kakao)

## 코드 배포

운영 배포는 [README의 GitHub Actions 절차](../README.md#deploy-on-cloudflare-workers)를 사용한다. 로컬 `wrangler whoami`의 계정이 운영 계정과 다를 수 있으므로, 로컬 배포 전에는 대상 계정과 기존 `oshi-market` Worker 조회 성공을 확인한다. Worker 조회 실패 상태에서는 `deploy`를 실행하지 않는다.

## 실제 계정 검증

- 모바일·데스크톱에서 각 공급자로 신규 가입하고 MY에 프로필이 생성되는지 확인한다.
- 로그아웃 후 같은 계정으로 재로그인해 기존 프로필·매물·주문이 유지되는지 확인한다.
- `/login?next=%2Fcheckout`에서 시작해 로그인 후 주문 화면으로 돌아오는지 확인한다.
- 공급자 동의 취소 시 로그인 실패 표시와 재시도를 확인한다.
- 기존 이메일 계정과 소셜 계정의 연결 결과도 확인한다. 서로 다른 이메일이나 이메일 없는 카카오 계정은 별도 사용자일 수 있다. 이름·전화번호만으로 기존 계정을 합치지 않는다. 수동 계정 연결 화면은 이번 범위에 포함하지 않는다.

로컬 브라우저 테스트는 Supabase 이동 요청·세션·실패 응답을 대체한다. 실제 Google·Kakao 동의 화면이나 운영 설정 완료를 검증하지 않는다. 현재 구현 계약은 [SPEC](SPEC.md#기술), 선택 근거는 [결정 기록](ADR-004-social-login.md) 참고.
