"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from './useAuth';
import { supabase } from '@/lib/supabase';
import { Card } from './Card';

export function PhoneAccessGate({ next, children }: { next: string; children: React.ReactNode }) {
  const user = useAuth();
  const [result, setResult] = useState<{ id: string; verified: boolean }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.resolve(supabase.rpc('my_phone_verified')).then(({ data, error }) => {
      if (active) setResult({ id: user.id, verified: !error && data === true });
    }).catch(() => { if (active) setResult({ id: user.id, verified: false }); });
    return () => { active = false; };
  }, [user, attempt]);
  if (user === undefined || (user && result?.id !== user.id)) return <Card>인증 상태 확인 중</Card>;
  if (!user) return <Card><Link href={`/login?next=${encodeURIComponent(next)}`}>로그인 필요</Link></Card>;
  if (result?.verified) return children;
  return <Card><p className="mb-3 font-bold">휴대폰 문자 인증 필요</p>
    <Link className="inline-flex min-h-11 items-center underline" href={`/me/verification?next=${encodeURIComponent(next)}`}>휴대폰 인증</Link>
    <button className="ml-4 min-h-11 underline" onClick={() => setAttempt(n => n + 1)}>다시 확인</button></Card>;
}
