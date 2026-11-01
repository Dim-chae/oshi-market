"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/Card";
import { useAuth } from "@/components/useAuth";
import { supabase } from "@/lib/supabase";

// 메일로 받은 링크를 누르면 로그인. 비밀번호 없음, 처음이면 자동 가입
export function LoginForm() {
  const router = useRouter();
  const user = useAuth();
  const next = useSearchParams().get("next") ?? "/";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // 링크로 돌아와서 세션이 잡히면 원래 가려던 곳으로
  useEffect(() => {
    if (user) router.replace(next);
  }, [user, next, router]);

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${location.origin}/login?next=${encodeURIComponent(next)}`,
      },
    });
    setBusy(false);
    if (error) setError("메일 전송 실패");
    else setSent(true);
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
    <Card>
      <form onSubmit={sendLink}>
        <h2 className="mb-3 font-bold text-[15px]">이메일로 시작하기</h2>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="이메일"
          className="h-11 w-full rounded border border-line px-3 text-sm"
        />
        <button
          disabled={busy || !email}
          className="mt-3 h-12 w-full rounded bg-accent font-bold text-white disabled:opacity-40"
        >
          로그인 링크 받기
        </button>
        {error && (
          <p className="mt-2 text-center text-xs text-point">{error}</p>
        )}
      </form>
    </Card>
  );
}
