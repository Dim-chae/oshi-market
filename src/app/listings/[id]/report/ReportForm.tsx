"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useAuth } from "@/components/useAuth";
import { supabase } from "@/lib/supabase";
import { REPORT_REASONS, reportError, type ReportReason } from "@/lib/listing-reports";

export function ReportForm({ listingId }: { listingId: string }) {
  const user = useAuth();
  const [reason, setReason] = useState<ReportReason>("counterfeit");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  if (user === undefined) return <p role="status" className="text-sm">로그인 확인 중</p>;
  if (!user) return <Link className="inline-flex min-h-11 items-center text-sm underline" href={`/login?next=${encodeURIComponent(`/listings/${listingId}/report`)}`}>로그인 후 신고</Link>;
  if (done) return <div><p role="status" className="font-bold">신고 접수 완료</p><Link href="/support/reports" className="mt-4 inline-flex min-h-11 items-center text-sm underline">내 신고 내역</Link></div>;
  return <form onSubmit={async e => {
    e.preventDefault();
    if (running.current) return;
    if (details.trim().length < 10) { setError("신고 내용 10자 이상 입력"); return; }
    running.current = true; setBusy(true); setError("");
    try {
      const result = await supabase.rpc("report_listing", { p_listing_id: listingId, p_reason: reason, p_details: details.trim() });
      if (result.error) setError(reportError(result.error.message));
      else setDone(true);
    } catch { setError("접수 실패 · 다시 시도"); }
    finally { running.current = false; setBusy(false); }
  }} className="space-y-6">
    <fieldset disabled={busy}><legend className="mb-2 text-sm font-bold">신고 사유</legend>
      {Object.entries(REPORT_REASONS).map(([value,label]) => <label key={value} className="flex min-h-11 items-center gap-3 border-b border-line text-sm">
        <input type="radio" name="reason" value={value} checked={reason === value} onChange={()=>setReason(value as ReportReason)} className="size-4 accent-ink" />{label}
      </label>)}
    </fieldset>
    <div><label htmlFor="report-details" className="mb-2 block text-sm font-bold">신고 내용</label>
      <textarea id="report-details" required minLength={10} maxLength={2000} disabled={busy} value={details} onChange={e=>setDetails(e.target.value)} className="min-h-36 w-full rounded border border-line bg-transparent p-3 text-base focus-visible:outline-2 focus-visible:outline-ink" />
    </div>
    {error && <p role="alert" className="text-sm text-point">{error}</p>}
    <button disabled={busy} className="min-h-12 w-full rounded bg-accent text-sm font-bold text-white disabled:opacity-40">{busy ? "접수 중" : "신고 접수"}</button>
  </form>;
}
