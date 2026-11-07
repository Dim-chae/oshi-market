"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/Card";
import { useAuth } from "@/components/useAuth";
import { navigateAuth } from "@/lib/auth-navigation";
import { supabase } from "@/lib/supabase";
import { passwordRecoveryPending } from "@/lib/password-recovery";
import { authRedirectOrigin } from "@/lib/auth-redirect";
import { getLoginNext } from "@/lib/login";
import { loadLoginMethods, type LoginMethods } from "@/lib/login-methods";
import { browserSupabaseUrl } from "@/lib/dev-supabase";
import { EmailPasswordForm } from "./EmailPasswordForm";

// 비밀번호·소셜 인증 후 같은 브라우저 세션으로 로그인
export function LoginForm() {
  const router = useRouter();
  const user = useAuth();
  const searchParams = useSearchParams();
  const next = getLoginNext(searchParams.get("next"));
  const [busy, setBusy] = useState<"email" | "google" | "kakao" | null>(null);
  const [error, setError] = useState("");
  const [methods, setMethods] = useState<LoginMethods | null>(null);
  const [settingsError, setSettingsError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    void loadLoginMethods(browserSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL!), process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, controller.signal)
      .then(value => { if (active) { setMethods(value); setSettingsError(false); } })
      .catch(() => { if (active) setSettingsError(true); })
      .finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [reload]);

  useEffect(() => {
    const hash = new URLSearchParams(location.hash.slice(1));
    const failed = [searchParams, hash].some((params) =>
      ["error", "error_code", "error_description"].some((key) => params.has(key)),
    );
    if (!failed) return;
    // 세션 초기화 뒤 오류를 표시하고 공급자가 돌려준 원문은 노출하지 않는다.
    let active = true;
    void supabase.auth.getSession().then(() => {
      if (!active) return;
      setError("로그인 취소 또는 실패 · 다시 시도");
      history.replaceState(history.state, "", `/login?next=${encodeURIComponent(next)}`);
    });
    return () => { active = false; };
  }, [searchParams, next]);

  // 세션이 잡히면 현재 사이트의 원래 목적지로
  useEffect(() => {
    if (user) navigateAuth(router, passwordRecoveryPending() ? "/login/password" : next, true);
  }, [user, next, router]);

  async function signIn(provider: "google" | "kakao") {
    if (busy || !methods?.[provider]) return;
    setBusy(provider);
    setError("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${authRedirectOrigin()}/login?next=${encodeURIComponent(next)}`,
          ...(provider === "kakao" ? { queryParams: { scope: "profile_nickname profile_image" } } : {}),
        },
      });
      if (error) throw error;
    } catch {
      setError("로그인 연결 실패 · 다시 시도");
      setBusy(null);
    }
  }

  return (
    <Card className="md:mx-auto md:max-w-sm">
      {settingsError ? <div role="alert" aria-label="로그인 설정 오류">
        <p className="text-sm text-point">로그인 설정 조회 실패</p>
        <button className="min-h-11 text-sm underline" onClick={()=>{setSettingsError(false);setMethods(null);setReload(value=>value+1);}}>다시 시도</button>
      </div> : methods === null ? <p role="status" className="text-sm">로그인 수단 확인 중</p>
        : !methods.google && !methods.kakao && !methods.email ? <p role="status" className="text-sm">이용 가능한 로그인 수단 없음</p> : null}
      {methods && (methods.kakao || methods.google) && <div className={`grid gap-3 ${methods.email ? "mb-6 border-b border-line pb-6" : ""}`}>
        {(["kakao", "google"] as const).filter(provider=>methods[provider]).map((provider) => (
          <button
            key={provider}
            type="button"
            disabled={busy !== null || user === undefined}
            onClick={() => signIn(provider)}
            className="h-12 w-full rounded border border-accent bg-card text-sm font-bold hover:bg-chip focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40"
          >
            {provider === "kakao" ? "카카오" : "Google"}로 로그인{busy === provider ? " 연결 중" : ""}
          </button>
        ))}
      </div>}
      {methods?.email && <EmailPasswordForm next={next} disabled={busy !== null || user === undefined} onBusyChange={value => setBusy(value ? "email" : null)} />}
      {error && <p role="alert" aria-label="로그인 오류" className="mt-3 text-center text-xs text-point">{error}</p>}
    </Card>
  );
}
