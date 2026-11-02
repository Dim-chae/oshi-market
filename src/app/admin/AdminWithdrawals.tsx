"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type WithdrawalRequest = {
  id: string; user_id: string; reason: string; nickname: string | null; created_at: string;
  status: 'pending' | 'processing' | 'completed'; blocker: string | null;
};
const blockers: Record<string, string> = {
  self_approval: '다른 운영자 승인 필요',
  last_admin: '마지막 운영자 · 다른 운영자 등록 필요',
  active_orders: '진행 거래·환불 종료 후 승인 가능',
  pending_payment: '결제·환불 확인 후 승인 가능',
};

function ApprovalConfirmation({ onDismiss, onConfirm }: { onDismiss(): void; onConfirm(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => {
    const trigger = document.activeElement;
    const dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus(); };
  }, []);
  return <dialog ref={ref} aria-labelledby={title} onCancel={onDismiss}
    className="m-auto w-[calc(100%-2rem)] max-w-sm rounded border-0 bg-card p-5 text-ink backdrop:bg-ink/40">
    <h2 id={title} className="break-keep text-base font-bold">회원 탈퇴를 승인하고 계정 정보를 삭제하시겠습니까?</h2>
    <div className="mt-5 flex gap-2">
      <button type="button" onClick={onDismiss} className="min-h-11 flex-1 rounded bg-chip text-sm focus-visible:outline-2">돌아가기</button>
      <button type="button" onClick={onConfirm} className="min-h-11 flex-1 rounded bg-accent text-sm font-bold text-white focus-visible:outline-2">탈퇴 승인</button>
    </div>
  </dialog>;
}

export function AdminWithdrawals() {
  const [rows, setRows] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await supabase.rpc("admin_withdrawals");
      if (result.error) throw Error('load failed');
      setRows(result.data ?? []); setError("");
    } catch { setError("신청 조회 실패 · 다시 조회"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function approve(id: string) {
    if (busy) return;
    setConfirm(null); setBusy(id); setError(""); setMessage("");
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !data.session) throw Error('login required');
      const response = await fetch('/api/admin/withdrawals', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify({ id }),
      });
      const result = await response.json();
      if (!response.ok || !['processing', 'completed'].includes(result.state)) throw Error('approval failed');
      setMessage(result.state === 'completed' ? '탈퇴 처리 완료' : '사진 정리 중 · 처리 재시도로 계속 진행');
      await load();
    } catch { setError('탈퇴 처리 미완료 · 다시 조회 후 재시도'); }
    finally { setBusy(null); }
  }

  return <section aria-label="탈퇴 신청 관리" className="px-4 py-5 md:px-0">
    <div className="flex items-center justify-between">
      <h2 className="font-bold">탈퇴 신청</h2>
      <button disabled={loading || !!busy} onClick={() => void load()} className="min-h-11 text-sm underline disabled:opacity-40">다시 조회</button>
    </div>
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
    {error && <p role="alert" className="py-4 text-sm text-point">{error}</p>}
    {loading ? <p role="status" className="py-6 text-sm">불러오는 중</p> : !error && rows.length === 0 ? <p className="py-8 text-sm">탈퇴 신청 없음</p> : rows.map(row => <article key={row.id} className="border-b border-line py-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 break-words font-bold">{row.nickname?.trim() || '회원'}</h3>
        <span className="shrink-0">{row.status === 'completed' ? '처리 완료' : row.status === 'processing' ? '처리 중' : '승인 대기'}</span>
      </div>
      <p className="mt-2 break-all text-xs text-sub">회원 번호 {row.user_id}</p>
      <p className="mt-2 whitespace-pre-wrap break-words">{row.reason || '사유 없음'}</p>
      {row.status !== 'completed' && <div className="mt-3">
        {row.blocker && <p className="mb-2 text-sm text-point">{blockers[row.blocker] ?? '계정 상태 확인 필요'}</p>}
        <button type="button" disabled={!!busy || !!row.blocker}
          onClick={() => setConfirm(row.id)} className="min-h-11 rounded bg-accent px-4 font-bold text-white disabled:opacity-40">
          {busy === row.id ? '처리 중' : row.status === 'processing' ? '처리 재시도' : '탈퇴 승인'}
        </button>
      </div>}
    </article>)}
    {confirm && <ApprovalConfirmation onDismiss={() => setConfirm(null)} onConfirm={() => void approve(confirm)} />}
  </section>;
}
