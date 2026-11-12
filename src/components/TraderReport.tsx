"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from './useAuth';
import { supabase } from '@/lib/supabase';
import { FraudHelp } from './FraudHelp';

export function TraderReport({ sellerId, targetUserId, orderId }: { sellerId?: string; targetUserId: string | null; orderId?: string }) {
  const user = useAuth();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('fraud');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [suspended, setSuspended] = useState<boolean | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    if (orderId && !user) return;
    const query = orderId ? supabase.rpc('order_trade_suspended', { p_order_id: orderId }) : sellerId ? supabase.rpc('seller_trade_suspended', { p_seller_id: sellerId }) : null;
    if (query) Promise.resolve(query).then(({ data, error }) => { if (active) setSuspended(error || typeof data !== 'boolean' ? null : data); }).catch(() => { if (active) setSuspended(null); });
    return () => { active = false; };
  }, [orderId, sellerId, user, attempt]);
  async function report() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      let target = sellerId;
      if (!target) {
        const result = await supabase.from('sellers').select('id').eq('user_id', targetUserId).single();
        if (result.error || !result.data) throw Error('target');
        target = result.data.id;
      }
      const result = await supabase.rpc('report_trader', { p_seller_id: target, p_reason: reason, p_details: details.trim(), p_order_id: orderId ?? null });
      if (result.error) throw Error('report');
      setDone(true); setSuspended(true);
    } catch { setError('신고 접수 실패 · 입력·접수 제한 확인 후 재시도'); }
    finally { setBusy(false); }
  }
  return <section aria-label="거래 신고" className="my-3 space-y-3 px-4 md:px-0">
    {(suspended || done) && <p role="status" className="rounded border border-line p-3 text-sm font-bold text-point">거래 일시 정지 · 운영자 검토 중{orderId && ' · 기존 주문 처리 유지'}</p>}
    {suspended === null && <button onClick={() => setAttempt(n => n + 1)} className="min-h-11 text-xs underline">거래 제한 상태 다시 확인</button>}
    {targetUserId && user?.id !== targetUserId && (user === null ? <Link className="inline-flex min-h-11 items-center text-sm underline" href={`/login?next=${encodeURIComponent(path)}`}>신고</Link> : user && <button onClick={() => setOpen(v => !v)} className="min-h-11 text-sm underline">신고</button>)}
    {open && (done ? <><h2 className="font-bold">신고 접수 완료</h2><FraudHelp /></> : <div className="space-y-3 rounded border border-line p-4">
      <h2 className="font-bold">거래 신고</h2>
      <p className="text-sm">접수 즉시 해당 계정·등록 계좌의 신규 거래 정지 · 운영자 검토 후 유지·해제</p>
      <label className="block text-sm">신고 사유<select aria-label="신고 사유" disabled={busy} value={reason} onChange={e => setReason(e.target.value)} className="mt-2 h-12 w-full rounded border border-line bg-card px-3">
        <option value="fraud">사기 의심</option><option value="non_delivery">입금 후 미발송</option><option value="abuse">협박·거래 방해</option><option value="other">기타</option>
      </select></label>
      <label className="block text-sm">신고 내용<textarea aria-label="신고 내용" disabled={busy} value={details} onChange={e => setDetails(e.target.value)} minLength={10} maxLength={2000} className="mt-2 min-h-28 w-full rounded border border-line p-3" /></label>
      {error && <p role="alert" className="text-sm text-point">{error}</p>}
      <button disabled={busy || details.trim().length < 10} onClick={() => void report()} className="min-h-12 w-full rounded bg-accent text-sm font-bold text-white disabled:opacity-40">{busy ? '접수 중' : '신고 접수'}</button>
    </div>)}
  </section>;
}
