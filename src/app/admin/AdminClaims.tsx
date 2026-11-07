"use client";

import { displayPhotoUrl } from "@/lib/dev-supabase";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { won } from "@/lib/format";

type Claim = {
  order_id: string; reason: string; detail: string; photos: string[];
  created_at: string; order_total: number; item_title: string | null;
  refund_amount: number | null; return_tracking: string | null;
};
type Decision = { id: string; order_id: string; action: string; note: string; created_at: string };
const REASONS: Record<string, string> = { grade: "등급 다름", missing: "구성품 누락", damaged: "파손", other: "기타" };

export function AdminClaims() {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [history, setHistory] = useState<Decision[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const [queue, decisions] = await Promise.all([
      supabase.rpc("admin_claims"),
      supabase.from("claim_decisions").select("id, order_id, action, note, created_at").order("created_at", { ascending: false }).limit(30),
    ]);
    if (queue.error || decisions.error) setError("클레임 조회 실패");
    else { setError(""); setClaims(queue.data ?? []); setHistory(decisions.data ?? []); }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return <section className="px-4 py-5 md:px-0" aria-label="클레임 관리">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-base font-bold">운영자 확인 {claims.length}</h2>
      <button disabled={loading} onClick={() => { setLoading(true); void load(); }} className="min-h-11 px-3 text-sm underline disabled:opacity-40">새로고침</button>
    </div>
    {loading && <p role="status" className="py-8 text-sm">불러오는 중</p>}
    {error && <p role="alert" className="py-4 text-sm text-point">{error}</p>}
    {!loading && !error && claims.length === 0 && <p className="py-10 text-center text-sm">확인할 클레임 없음</p>}
    {!loading && !error && claims.map((claim) => <ClaimReview key={claim.order_id} claim={claim} onDone={load} />)}
    <h2 className="mt-8 border-t border-line pt-5 text-base font-bold">최근 처리 이력</h2>
    {!loading && !error && history.length === 0 && <p className="py-6 text-sm">처리 이력 없음</p>}
    {!error && history.map((entry) => <div key={entry.id} className="border-b border-line py-4 text-sm">
      <p className="font-bold">{entry.action === "return" ? "반품 진행" : "클레임 기각"}</p>
      <p className="mt-1 break-all text-xs">주문 {entry.order_id}</p>
      <p className="mt-2 whitespace-pre-wrap break-words">{entry.note}</p>
      <time className="mt-2 block text-xs" dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString("ko-KR")}</time>
    </div>)}
  </section>;
}

function ClaimReview({ claim, onDone }: { claim: Claim; onDone: () => Promise<void> }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  async function resolve(action: "return" | "dismiss") {
    if (running.current || !note.trim()) return;
    if (!window.confirm(action === "return" ? "반품 진행?" : "클레임 기각?")) return;
    running.current = true;
    setBusy(true); setError("");
    try {
      const { error } = await supabase.rpc("resolve_claim", { p_order_id: claim.order_id, p_action: action, p_note: note.trim() });
      if (error) { setError("처리 실패 · 새로고침 후 재확인"); return; }
      await onDone();
    } finally { running.current = false; setBusy(false); }
  }
  return <article className="border-b border-line py-5">
    <h3 className="break-words font-bold">{claim.item_title ?? "주문 상품"}</h3>
    <p className="mt-1 break-all text-xs">주문 {claim.order_id}</p>
    <p className="mt-2 text-sm">{REASONS[claim.reason] ?? claim.reason} · {won(claim.order_total)}</p>
    {claim.refund_amount !== null && <p className="mt-1 text-sm">기존 환불 제안 {won(claim.refund_amount)}</p>}
    <p className="mt-3 whitespace-pre-wrap break-words text-sm">{claim.detail}</p>
    <div className="mt-3 flex flex-wrap gap-2">
      {claim.photos.map((photo, index) => <a key={photo} href={photo} target="_blank" rel="noreferrer" className="size-20 overflow-hidden rounded">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={displayPhotoUrl(photo)} alt={`클레임 사진 ${index + 1}`} className="size-full object-cover" />
      </a>)}
    </div>
    <label className="mt-4 block text-sm font-bold" htmlFor={`note-${claim.order_id}`}>처리 사유</label>
    <textarea id={`note-${claim.order_id}`} value={note} maxLength={2000} disabled={busy}
      onChange={(e) => setNote(e.target.value)} rows={3}
      className="mt-2 w-full rounded border border-line px-3 py-2 text-sm focus-visible:outline-2" />
    <div className="mt-3 flex gap-2">
      <button disabled={busy || !note.trim()} onClick={() => resolve("return")} className="min-h-11 flex-1 rounded bg-accent px-3 text-sm font-bold text-white disabled:opacity-40">반품 진행</button>
      <button disabled={busy || !note.trim()} onClick={() => resolve("dismiss")} className="min-h-11 flex-1 rounded bg-chip px-3 text-sm disabled:opacity-40">클레임 기각</button>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-point">{error}</p>}
  </article>;
}
