"use client";
import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/useAuth';
import { supabase } from '@/lib/supabase';
import { Card } from '@/components/Card';

export function VerificationStatus({ next = '/me' }: { next?: string }) {
  const user = useAuth();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [test, setTest] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(action: 'send' | 'verify') {
    setBusy(true); setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/phone', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ action, phone, code }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (action === 'send') { setSent(true); setTest(result.test === true); setCode(''); }
      else setDone(true);
    } catch (e) { setError(e instanceof Error ? e.message : '인증 요청 실패'); }
    finally { setBusy(false); }
  }
  if (user === undefined) return <Card>불러오는 중</Card>;
  if (!user) return <Card><Link href={`/login?next=${encodeURIComponent('/me/verification?next=' + encodeURIComponent(next))}`}>로그인 필요</Link></Card>;
  return <Card><h2 className="mb-4 font-bold">휴대폰 문자 인증</h2>
    <p className="mb-4 text-sm">휴대폰 번호당 계정 하나 · 실명·계좌 명의 확인과 별개</p>
    {done ? <><p role="status">{test ? '테스트 인증 완료 · 거래 인증으로 사용 불가' : '인증 완료'}</p><Link href={next} className="inline-flex min-h-11 items-center underline">돌아가기</Link></> : <>
      <label className="block text-sm">휴대폰 번호<input type="tel" autoComplete="tel" value={phone} onChange={e => { setPhone(e.target.value); setSent(false); }} className="my-2 h-12 w-full rounded border border-line px-3" /></label>
      <button disabled={busy || !phone} onClick={() => void submit('send')} className="min-h-11 rounded bg-accent px-4 text-white disabled:opacity-40">{sent ? '인증번호 재전송' : '인증번호 전송'}</button>
      {sent && <><p role="status" className="my-3 text-sm">{test ? '로컬 테스트 · 서버 콘솔에서 인증번호 확인' : '인증번호 발송 · 5분 이내 입력'}</p>
        <label className="block text-sm">인증번호<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value)} className="my-2 h-12 w-full rounded border border-line px-3" /></label>
        <button disabled={busy || !/^\d{6}$/.test(code)} onClick={() => void submit('verify')} className="min-h-11 rounded bg-accent px-4 text-white disabled:opacity-40">인증 확인</button></>}
    </>}
    {error && <p role="alert" className="mt-3 text-sm text-point">{error}</p>}
  </Card>;
}
