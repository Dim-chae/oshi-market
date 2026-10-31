"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/Card";
import { supabase } from "@/lib/supabase";

// 이메일로 받은 인증번호를 넣는 방식. 비밀번호 없음, 처음이면 자동 가입
export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next") ?? "/";
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim() });
    setBusy(false);
    if (error) setError("메일을 못 보냈어요. 잠시 뒤 다시 해주세요");
    else setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) setError("인증번호가 맞지 않아요");
    else router.replace(next);
  }

  const input = "h-11 w-full rounded-xl border border-line px-3 text-sm";
  const button = "mt-3 h-12 w-full rounded-2xl bg-accent font-bold text-white disabled:opacity-40";

  return (
    <Card>
      {!sent ? (
        <form onSubmit={sendCode}>
          <h2 className="mb-3 font-display text-[17px]">이메일로 시작하기</h2>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="이메일" className={input} />
          <button disabled={busy || !email} className={button}>
            인증번호 받기
          </button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <h2 className="mb-1 font-display text-[17px]">인증번호 입력</h2>
          <p className="mb-3 text-xs text-sub">{email}로 보냈어요</p>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="숫자 6자리"
            className={input}
          />
          <button disabled={busy || code.length < 6} className={button}>
            로그인
          </button>
          <button type="button" onClick={() => setSent(false)} className="mt-2 w-full text-xs text-sub">
            이메일 다시 입력
          </button>
        </form>
      )}
      {error && <p className="mt-2 text-center text-xs text-accent">{error}</p>}
    </Card>
  );
}
