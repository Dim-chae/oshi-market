"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/Card";
import { useAuth } from "@/components/useAuth";
import { supabase } from "@/lib/supabase";
import { getLoginNext } from "@/lib/login";
import { loadLoginMethods, type LoginMethods } from "@/lib/login-methods";

// 이메일 링크·소셜 인증 후 같은 브라우저 세션으로 로그인. 처음이면 자동 가입
export function LoginForm() {
  const router = useRouter();
  const user = useAuth();
  const searchParams = useSearchParams();
  const next = getLoginNext(searchParams.get("next"));
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<"email" | "google" | "kakao" | null>(null);
  const [error, setError] = useState("");
  const [methods, setMethods] = useState<LoginMethods | null>(null);
  const [settingsError, setSettingsError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    void loadLoginMethods(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, controller.signal)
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

  // 링크로 돌아와서 세션이 잡히면 원래 가려던 곳으로
  useEffect(() => {
    if (user) router.replace(next);
  }, [user, next, router]);

  async function signIn(provider: "google" | "kakao") {
    if (busy || !methods?.[provider]) return;
    setBusy(provider);
    setError("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${location.origin}/login?next=${encodeURIComponent(next)}`,
          ...(provider === "kakao" ? { queryParams: { scope: "profile_nickname profile_image" } } : {}),
        },
      });
      if (error) throw error;
    } catch {
      setError("로그인 연결 실패 · 다시 시도");
      setBusy(null);
    }
  }

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !methods?.email) return;
    setBusy("email");
    setError("");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: `${location.origin}/login?next=${encodeURIComponent(next)}`,
        },
      });
      if (error) throw error;
      setSent(true);
    } catch {
      setError("메일 전송 실패 · 다시 시도");
    } finally {
      setBusy(null);
    }
  }

  if (sent) {
    return (
      <Card className="text-center">
        <h2 className="mb-2 font-bold text-[15px]">로그인 메일 발송</h2>
        <p className="text-sm text-sub">{email}</p>
        <button
          type="button"
          onClick={() => setSent(false)}
          className="mt-4 text-xs text-sub"
        >
          이메일 다시 입력
        </button>
      </Card>
    );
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
      {methods?.email && <form onSubmit={sendLink}>
        <h2 className="mb-3 font-bold text-[15px]">이메일로 시작하기</h2>
        <input
          type="email"
          aria-label="이메일"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="이메일"
          className="h-11 w-full rounded border border-line px-3 text-sm"
        />
        <button
          disabled={busy !== null || user === undefined || !email}
          className="mt-3 h-12 w-full rounded bg-accent font-bold text-white disabled:opacity-40"
        >
          {busy === "email" ? "메일 전송 중" : "로그인 링크 받기"}
        </button>
      </form>}
      {error && <p role="alert" aria-label="로그인 오류" className="mt-3 text-center text-xs text-point">{error}</p>}
    </Card>
  );
}
