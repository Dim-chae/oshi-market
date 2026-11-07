"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { navigateAuth } from "@/lib/auth-navigation";
import { supabase } from "@/lib/supabase";
import { authRedirectOrigin } from "@/lib/auth-redirect";

type Mode = "login" | "signup" | "reset";

export function EmailPasswordForm({ next, disabled, onBusyChange }: {
  next: string;
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function changeMode(value: Mode) {
    setMode(value);
    setPassword("");
    setConfirmation("");
    setMessage("");
    setError("");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || disabled) return;
    setError("");
    setMessage("");
    if (mode === "signup" && password !== confirmation) {
      setError("비밀번호 확인 불일치");
      return;
    }
    setBusy(true);
    onBusyChange(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          setError(error.code === "email_not_confirmed" ? "가입 확인 메일 확인 필요" : "로그인 실패 · 이메일·비밀번호 확인");
          return;
        }
        setPassword("");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { emailRedirectTo: `${authRedirectOrigin()}/login?next=${encodeURIComponent(next)}` },
        });
        if (error) {
          setError("회원가입 실패 · 이메일·비밀번호 조건 확인");
          return;
        }
        setPassword("");
        setConfirmation("");
        if (!data.session) setMessage("가입 확인 메일 발송 · 이메일 인증 후 로그인");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${authRedirectOrigin()}/login/password?next=${encodeURIComponent(next)}`,
        });
        if (error) {
          setError("재설정 메일 전송 실패 · 다시 시도");
          return;
        }
        navigateAuth(router, `/login/password?next=${encodeURIComponent(next)}&sent=1`);
      }
    } catch {
      setError("인증 연결 실패 · 다시 시도");
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  return <div>
    <form onSubmit={submit}>
      <h2 className="mb-3 text-[15px] font-bold">{mode === "signup" ? "이메일 회원가입" : mode === "reset" ? "비밀번호 설정·재설정" : "이메일 로그인"}</h2>
      <fieldset disabled={disabled || busy} className="space-y-3 disabled:opacity-50">
        <label className="block text-sm">이메일
          <input type="email" name="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="mt-1 h-11 w-full rounded border border-line px-3 text-sm" />
        </label>
        {mode !== "reset" && <label className="block text-sm">비밀번호
          <input type="password" name="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={mode === "signup" ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} aria-describedby={mode === "signup" ? "signup-password-hint" : undefined} className="mt-1 h-11 w-full rounded border border-line px-3 text-sm" />
        </label>}
        {mode === "signup" && <>
          <p id="signup-password-hint" className="text-xs text-sub">비밀번호 8자 이상</p>
          <label className="block text-sm">비밀번호 확인
            <input type="password" name="password-confirmation" autoComplete="new-password" required minLength={8} value={confirmation} onChange={e => setConfirmation(e.target.value)} className="mt-1 h-11 w-full rounded border border-line px-3 text-sm" />
          </label>
        </>}
        <button disabled={disabled || busy || !email || (mode !== "reset" && !password)} className="h-12 w-full rounded bg-accent font-bold text-white disabled:opacity-40">
          {busy ? "처리 중" : mode === "signup" ? "회원가입" : mode === "reset" ? "재설정 메일 받기" : "로그인"}
        </button>
      </fieldset>
    </form>
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
    {error && <p role="alert" aria-label="이메일 로그인 오류" className="mt-3 text-xs text-point">{error}</p>}
    <div className="mt-2 flex flex-wrap justify-between gap-x-4">
      {mode === "login" ? <>
        <button type="button" disabled={disabled || busy} onClick={() => changeMode("signup")} className="min-h-11 text-xs underline disabled:opacity-40">회원가입</button>
        <button type="button" disabled={disabled || busy} onClick={() => changeMode("reset")} className="min-h-11 text-xs underline disabled:opacity-40">비밀번호 설정·찾기</button>
      </> : <button type="button" disabled={disabled || busy} onClick={() => changeMode("login")} className="min-h-11 text-xs underline disabled:opacity-40">로그인으로 돌아가기</button>}
    </div>
  </div>;
}
