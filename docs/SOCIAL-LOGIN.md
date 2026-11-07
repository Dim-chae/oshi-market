---
description: "이메일·비밀번호와 소셜 로그인 설정, 개발 미리보기 복귀 주소, 메일 링크 직접 인증과 실제 계정 검증."
---

# 이메일·소셜 로그인 활성화

대상: 오시마켓 운영자. 로그인 버튼 구현과 외부 서비스 활성화는 별개다. 아래 설정과 실제 계정 검증을 마쳐야 운영 로그인을 사용할 수 있다.

## 이메일·비밀번호

이메일 로그인은 `signInWithPassword`를 사용한다. 정상 로그인마다 메일을 보내지 않고 현재 브라우저의 사이트에서 원래 목적지로 이동한다. 신규 가입은 이메일·8자 이상 비밀번호·비밀번호 확인을 입력하며, Supabase의 Confirm email이 켜져 있으면 최초 확인 메일 인증이 필요하다. 앱에서 이메일 확인을 임의로 해제하거나 계정을 자동 연결하지 않는다.

기존 매직링크 계정은 **비밀번호 설정·찾기**에서 한 번 재설정 메일을 받아 같은 계정에 비밀번호를 설정한다. 재설정 메일은 현재 사이트의 `/login/password?next=...`를 요청하며, 이 화면은 세션을 확인한 뒤 `updateUser({ password })`로 저장한다. 메일 발송 후에는 같은 사이트의 비밀번호 설정 화면을 연다. 링크가 만료되거나 인증에 실패하면 로그인으로 돌아가 재요청한다. 비밀번호는 앱 DB·로그·별도 브라우저 저장소에 보관하지 않는다. 인증 확인·가입 트리거·기존 RLS는 Supabase가 담당한다.

개발 미리보기의 메일 링크 인증:

1. 로그인 화면의 **비밀번호 설정·찾기**에서 재설정 메일을 요청한다.
2. 메일의 재설정 버튼을 누르는 대신 **링크 주소 복사** 후, 열려 있는 비밀번호 설정 화면의 **재설정 링크**에 붙여넣고 **링크 인증**을 누른다. 이미 누른 링크는 일회용 인증이 소모됐을 수 있으므로 새 메일을 요청한다.
3. 인증된 화면에서 새 비밀번호·확인을 입력하고 **비밀번호 저장**을 누른다. 저장 후 현재 사이트의 원래 목적지로 이동하며 이후에는 이메일·비밀번호로 로그인한다.

앱은 설정된 Supabase 프로젝트의 `/auth/v1/verify?token=...&type=recovery` 링크만 받는다. 링크를 열거나 `redirect_to`를 따르지 않고 해시를 `verifyOtp({ token_hash, type: "recovery" })`로 인증한다. 링크·해시는 URL·로그·별도 저장소에 기록하지 않는다. 다른 프로젝트·다른 인증 종류·중복 토큰·이미 사용한 링크는 거부한다. **링크 주소를 채팅이나 작업 기록에 전달하지 않는다.** 이 경로는 Supabase의 기본 확인 링크 형식을 기준으로 하며, 별도 메일 추적 URL을 사용하는 템플릿은 지원하지 않는다. [복구 결정](ADR-025-password-recovery-preview.md) 참고.

메일 링크를 직접 열었는데 Site URL의 홈으로 돌아오는 경우에는 `PASSWORD_RECOVERY` 이벤트 또는 복구 URL 조각을 확인해 `/login/password`로 이동한다. 이 처리는 해당 코드가 배포된 사이트에서 동작한다. 개발에서 시작한 인증을 다른 사이트로 자동 이전하지는 않는다.

비밀번호 로그인 자체는 외부 리다이렉트를 거치지 않는다. 가입 확인·재설정 메일과 소셜 로그인에는 아래 URL 설정이 여전히 필요하다. 실제 메일 전달·확인 링크·기존 계정 비밀번호 설정 성공은 별도 검증 대상이다. [비밀번호 로그인 결정](ADR-022-password-login.md) 참고.

## 활성화된 로그인 수단 표시

로그인 화면은 Supabase 공개 `/auth/v1/settings`의 `external.google`·`external.kakao`·`external.email`이 명시적으로 `true`인 수단만 표시한다. 설정을 확인하기 전이나 응답이 실패·잘못된 형식이면 공급자를 추측하지 않는다. 조회는 공개 키만 사용하고 로그인 세션을 보내지 않으며 캐시 없이 수행한다. 8초 제한·화면 이탈 취소·실패 재시도를 지원한다. 공급자를 켠 뒤에는 페이지 새로고침으로 반영한다.

2026-11-03 공개 설정 조회에서 카카오·이메일 활성, 구글 비활성을 확인했다. 버튼을 숨기거나 표시하는 것은 공급자 계약·동의 화면·실제 계정 로그인 성공을 검증한 결과가 아니다. 설정의 공개 응답 근거는 [Supabase Auth 구현](https://github.com/supabase/auth/blob/master/internal/api/settings.go) 참고. 기존 `next` 복귀 검증과 카카오 요청 범위는 유지한다.

## 공통 설정

1. Supabase → Authentication → URL Configuration의 Site URL을 `https://oshi.market`으로 유지한다.
2. Redirect URLs에 다음 패턴을 등록한다. `?next=` 쿼리가 포함된 복귀 URL까지 허용해야 한다.
   - `https://oshi.market/login**`
   - `https://oshi-market.oshi-market.workers.dev/login**`
   - 로컬 개발용 `http://localhost:3000/login**`
   - 로컬 개발용 `http://localhost:3001/login**`
   - 루프백 개발용 `http://127.0.0.1:3000/login**`
   - 루프백 개발용 `http://127.0.0.1:3001/login**`

   위 패턴은 `/login/password`와 `?next=`도 포함한다. 다른 포트·호스트로 개발하면 실제 접속 origin을 별도로 등록한다. Mew 미리보기에서는 Mew 호스트가 아닌 가상 localhost 주소의 origin으로 가입·재설정·OAuth 복귀 주소를 만든다. 직접 메일 링크를 눌러 개발로 돌아오려면 이 localhost 주소도 허용 목록에 있어야 한다. 미등록 URL은 Site URL로 대체될 수 있으므로 `redirectTo`를 코드에 넣는 것만으로 설정 완료로 보지 않는다. 메일 템플릿에 운영 주소나 `{{ .SiteURL }}`을 고정한 링크가 있다면 `{{ .ConfirmationURL }}` 또는 요청한 `{{ .RedirectTo }}`를 반영하도록 확인한다. [Supabase 복귀 URL](https://supabase.com/docs/guides/auth/redirect-urls)·[메일 템플릿](https://supabase.com/docs/guides/auth/auth-email-templates) 참고.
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

현재 카카오 요청은 `options.queryParams.scope`를 `profile_nickname profile_image`로 지정한다. 일반 `options.scopes`는 기본 범위에 추가되므로 이메일 제외 용도로 사용하지 않는다. Google의 요청 범위는 유지한다. 이메일 인증은 위 비밀번호 절차를 따른다.

카카오 동의항목을 저장한 뒤 기존 오류 화면 새로고침 대신 오시마켓 로그인 버튼에서 다시 시작한다. 실제 Supabase가 돌려주는 카카오 인가 URL의 `scope`에 두 항목만 있고 `account_email`이 없는지 확인한다. OAuth 공급자 업데이트 시에도 이 조건을 재확인한다. 인가 URL의 상태 값·토큰·비밀 키는 기록하지 않는다.

[카카오 오류 안내](https://developers.kakao.com/docs/ko/kakaologin/trouble-shooting), [Supabase 공급자 구현](https://github.com/supabase/auth/blob/master/internal/api/provider/kakao.go) 참고. 인가 URL의 범위 확인은 실제 계정 로그인 완료 검증과 구분한다.

[Supabase 카카오 설정 안내](https://supabase.com/docs/guides/auth/social-sign-in/auth-kakao)

## 코드 배포

운영 배포는 [README의 GitHub Actions 절차](../README.md#deploy-on-cloudflare-workers)를 사용한다. 로컬 `wrangler whoami`의 계정이 운영 계정과 다를 수 있으므로, 로컬 배포 전에는 대상 계정과 기존 `oshi-market` Worker 조회 성공을 확인한다. Worker 조회 실패 상태에서는 `deploy`를 실행하지 않는다.

## 실제 계정 검증

- 모바일·데스크톱에서 이메일 회원가입·최초 이메일 확인·비밀번호 로그인·틀린 비밀번호 재시도·비밀번호 재설정과 각 소셜 공급자의 가입을 확인한다.
- 기존 이메일 계정의 비밀번호 설정 후 기존 프로필·매물·주문이 유지되는지 확인한다. 로컬 3000·3001과 운영에서 가입·재설정 링크가 요청한 origin으로 돌아오는지 확인한다.
- MY에 프로필이 생성되는지 확인한다.
- 로그아웃 후 같은 계정으로 재로그인해 기존 프로필·매물·주문이 유지되는지 확인한다.
- `/login?next=%2Fcheckout`에서 시작해 로그인 후 주문 화면으로 돌아오는지 확인한다.
- 공급자 동의 취소 시 로그인 실패 표시와 재시도를 확인한다.
- 기존 이메일 계정과 소셜 계정의 연결 결과도 확인한다. 서로 다른 이메일이나 이메일 없는 카카오 계정은 별도 사용자일 수 있다. 이름·전화번호만으로 기존 계정을 합치지 않는다. 수동 계정 연결 화면은 이번 범위에 포함하지 않는다.

로컬 브라우저 테스트는 Supabase 이동 요청·세션·실패 응답을 대체한다. 실제 Google·Kakao 동의 화면이나 운영 설정 완료를 검증하지 않는다. 현재 구현 계약은 [SPEC](SPEC.md#기술), 선택 근거는 [결정 기록](ADR-004-social-login.md) 참고.
