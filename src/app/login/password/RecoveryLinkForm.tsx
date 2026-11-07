"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { recoveryTokenFromLink } from "@/lib/recovery-link";

export function RecoveryLinkForm() {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const token = recoveryTokenFromLink(link, process.env.NEXT_PUBLIC_SUPABASE_URL!);
    if (!token) { setError("재설정 메일의 링크 주소 확인 필요"); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: token, type: "recovery" });
      if (error || !data.session) { setError("재설정 링크 만료 또는 이미 사용 · 메일 재요청 필요"); return; }
      setLink("");
    } catch {
      setError("인증 연결 실패 · 다시 시도");
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="mt-4">
    <p id="recovery-link-hint" className="mb-3 text-sm">메일의 재설정 링크 주소 복사 후 붙여넣기 · 현재 화면에서 인증</p>
    <fieldset disabled={busy} className="space-y-3 disabled:opacity-50">
      <label className="block text-sm">재설정 링크
        <input type="url" name="recovery-link" autoComplete="off" spellCheck={false} required aria-describedby="recovery-link-hint" value={link} onChange={event => setLink(event.target.value)} className="mt-1 h-11 w-full rounded border border-line px-3 text-sm" />
      </label>
      <button disabled={busy || !link.trim()} className="h-12 w-full rounded bg-accent font-bold text-white disabled:opacity-40">{busy ? "인증 중" : "링크 인증"}</button>
    </fieldset>
    {error && <p role="alert" className="mt-3 text-xs text-point">{error}</p>}
  </form>;
}
