"use client";
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
type Report = { id: string; target_seller_id: string; order_id: string | null; reason: string; details: string; status: string; bank_labels: string[]; decision: string | null; trader_report_reviews: { action: string; decision: string; created_at: string }[] };
export function AdminTraderReports() {
  const [closed, setClosed] = useState(false);
  const [rows, setRows] = useState<Report[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt(n => n + 1), []);
  useEffect(() => {
    let active = true;
    let query = supabase.from('trader_reports').select('id,target_seller_id,order_id,reason,details,status,bank_labels,decision,trader_report_reviews(action,decision,created_at)');
    query = closed ? query.eq('status', 'released') : query.in('status', ['pending', 'maintained']);
    Promise.resolve(query.order('created_at', { ascending: !closed }).limit(100)).then(result => {
      if (!active) return;
      setError(!!result.error); if (!result.error) setRows(result.data as Report[]);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [closed, attempt]);
  return <section className="px-4 py-5 md:px-0"><h2 className="mb-4 font-bold">거래 신고·정지</h2>
    <div className="mb-4 flex rounded bg-chip p-1">{[false, true].map(value => <button key={String(value)} aria-pressed={closed === value} onClick={() => { setRows(null); setClosed(value); }} className={`min-h-11 flex-1 rounded text-sm ${closed === value ? 'bg-card font-bold' : ''}`}>{value ? '해제' : '접수·정지'}</button>)}</div>
    {error ? <div role="alert">신고 조회 실패 <button onClick={reload} className="min-h-11 underline">다시 조회</button></div> : rows === null ? <p role="status">불러오는 중</p> : !rows.length ? <p>신고 없음</p> : rows.map(row => <ReportRow key={row.id} row={row} reload={reload} />)}
  </section>;
}
function ReportRow({ row, reload }: { row: Report; reload: () => void }) {
  const [decision, setDecision] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function review(action: 'maintain' | 'release') {
    if (busy || !decision.trim() || !confirm(action === 'release' ? '해당 신고의 거래 정지를 해제할까요?' : '거래 정지를 유지할까요?')) return;
    setBusy(true); setError('');
    try {
      const result = await supabase.rpc('review_trader_report', { p_id: row.id, p_action: action, p_decision: decision.trim() });
      if (result.error) throw Error('review');
      setDecision(''); reload();
    } catch { setError('처리 실패 · 다시 조회 후 재시도'); }
    finally { setBusy(false); }
  }
  return <article className="space-y-3 border-b border-line py-5">
    <p className="font-bold">{row.status === 'pending' ? '검토 대기' : row.status === 'maintained' ? '정지 유지' : '정지 해제'}</p>
    <Link href={`/sellers/${row.target_seller_id}`} className="inline-flex min-h-11 items-center text-sm underline">대상 계정</Link>
    {row.order_id && <Link href={`/orders/${row.order_id}`} className="ml-4 text-sm underline">주문</Link>}
    <p className="text-sm">{({ fraud: '사기 의심', non_delivery: '입금 후 미발송', abuse: '협박·거래 방해', other: '기타' } as Record<string, string>)[row.reason]}</p>
    <p className="whitespace-pre-wrap break-words text-sm">{row.details}</p>
    <p className="text-sm">계좌: {row.bank_labels.join(', ') || '등록 없음'}</p>
    {row.trader_report_reviews?.map((r, i) => <p key={i} className="text-xs">{r.action === 'release' ? '해제' : '유지'} · {r.decision} · {new Date(r.created_at).toLocaleString('ko-KR')}</p>)}
    {row.status !== 'released' && <><label className="block text-sm">처리 사유<textarea aria-label="처리 사유" disabled={busy} maxLength={2000} value={decision} onChange={e => setDecision(e.target.value)} className="mt-2 min-h-24 w-full rounded border border-line p-3" /></label>
      <div className="flex gap-3">{(['maintain', 'release'] as const).map(action => <button key={action} disabled={busy || !decision.trim()} onClick={() => void review(action)} className="min-h-11 flex-1 rounded border border-line text-sm disabled:opacity-40">{action === 'maintain' ? '정지 유지' : '정지 해제'}</button>)}</div></>}
    {error && <p role="alert" className="text-sm text-point">{error}</p>}
  </article>;
}
