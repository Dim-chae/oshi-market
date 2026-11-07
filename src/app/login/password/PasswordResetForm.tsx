"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/Card";
import { useAuth } from "@/components/useAuth";
import { navigateAuth } from "@/lib/auth-navigation";
import { supabase } from "@/lib/supabase";
import { setPasswordRecoveryPending } from "@/lib/password-recovery";
import { getLoginNext } from "@/lib/login";
import { RecoveryLinkForm } from "./RecoveryLinkForm";

export function PasswordResetForm() {
  const user = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!user || busy) return;
    setError("");
    if (password !== confirmation) { setError("비밀번호 확인 불일치"); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) { setError("비밀번호 저장 실패 · 조건 확인 또는 재설정 메일 재요청"); return; }
      setPasswordRecoveryPending(false);
      setPassword("");
      setConfirmation("");
      navigateAuth(router, getLoginNext(params.get("next")), true);
    } catch {
      setError("인증 연결 실패 · 다시 시도");
    } finally {
      setBusy(false);
    }
  }

  return <Card className="md:mx-auto md:max-w-sm">
    <h1 className="mb-3 text-[15px] font-bold">비밀번호 설정</h1>
    {user === undefined ? <p role="status" className="text-sm">인증 확인 중</p> : !user ? <>
      {params.get("sent") === "1" ? <p role="status" className="text-sm">비밀번호 재설정 메일 발송</p> : <p role="alert" className="text-sm text-point">재설정 링크 만료 또는 인증 필요</p>}
      <RecoveryLinkForm />
      <Link href={`/login?next=${encodeURIComponent(getLoginNext(params.get("next")))}`} className="mt-3 inline-flex min-h-11 items-center text-sm underline">로그인으로 이동</Link>
    </> : <form onSubmit={submit}>
      <p id="reset-password-hint" className="mb-3 text-xs text-sub">비밀번호 8자 이상</p>
      <fieldset disabled={busy} className="space-y-3 disabled:opacity-50">
        <label className="block text-sm">새 비밀번호
          <input type="password" name="password" autoComplete="new-password" required minLength={8} aria-describedby="reset-password-hint" value={password} onChange={e => setPassword(e.target.value)} className="mt-1 h-11 w-full rounded border border-line px-3 text-sm" />
        </label>
        <label className="block text-sm">비밀번호 확인
          <input type="password" name="password-confirmation" autoComplete="new-password" required minLength={8} value={confirmation} onChange={e => setConfirmation(e.target.value)} className="mt-1 h-11 w-full rounded border border-line px-3 text-sm" />
        </label>
        <button disabled={busy || !password || !confirmation} className="h-12 w-full rounded bg-accent font-bold text-white disabled:opacity-40">{busy ? "저장 중" : "비밀번호 저장"}</button>
      </fieldset>
    </form>}
    {error && <p role="alert" className="mt-3 text-xs text-point">{error}</p>}
  </Card>;
}
