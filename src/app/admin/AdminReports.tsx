"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { REPORT_REASONS, REPORT_STATUS, type ListingReport } from "@/lib/listing-reports";

export function AdminReports() {
  const [rows, setRows] = useState<ListingReport[] | null>(null);
  const [error, setError] = useState(false);
  const [closed, setClosed] = useState(false);
  const request = useRef({value:0});
  const load = useCallback(async () => {
    const current = ++request.current.value;
    try {
      let query = supabase.from("listing_reports").select("id,listing_id,listing_title,reason,details,status,decision,created_at");
      query = closed ? query.neq("status","pending") : query.eq("status","pending");
      const result = await query.order("created_at",{ascending:closed ? false : true}).limit(100);
      if (current !== request.current.value) return;
      if (result.error) setError(true); else {setError(false);setRows(result.data as ListingReport[]);}
    } catch { if (current === request.current.value) setError(true); }
  },[closed]);
  useEffect(()=>{
    let active=true;
    const requests=request.current;
    void Promise.resolve().then(()=>{if(active)return load();});
    return ()=>{active=false;requests.value++;};
  },[load]);
  return <section className="px-4 py-5 md:px-0">
    <h2 className="mb-4 font-bold">판매글 신고</h2>
    <div className="mb-5 flex rounded bg-chip p-1">
      {[false,true].map(value=><button key={String(value)} aria-pressed={closed === value} onClick={()=>{if(closed===value)return;setRows(null);setClosed(value);}} className={`min-h-11 flex-1 rounded text-sm font-bold ${closed===value ? "bg-card" : "text-sub"}`}>{value ? "처리 완료" : "접수"}</button>)}
    </div>
    {error ? <div role="alert"><p className="text-sm text-point">신고 조회 실패</p><button onClick={load} className="min-h-11 text-sm underline">다시 시도</button></div>
      : rows === null ? <p role="status" className="text-sm">불러오는 중</p>
      : rows.length === 0 ? <p className="py-10 text-center text-sm text-sub">신고 없음</p>
      : rows.map(row=><Report key={row.id} row={row} onDone={load} />)}
  </section>;
}

function Report({row,onDone}:{row:ListingReport;onDone:()=>Promise<void>}) {
  const [decision,setDecision] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const running = useRef(false);
  async function review(action:"remove"|"dismiss") {
    if (running.current) return;
    if (!decision.trim()) {setError("처리 사유 입력");return;}
    if (!window.confirm(action === "remove" ? "판매글 삭제 및 신고 종결?" : "조치 없이 신고 종결?")) return;
    running.current=true;setBusy(true);setError("");
    try {
      const result = await supabase.rpc("review_listing_report",{p_id:row.id,p_action:action,p_decision:decision.trim()});
      if (result.error) setError("처리 실패, 새로고침 후 재확인"); else await onDone();
    } catch {setError("처리 실패, 다시 시도");}
    finally {running.current=false;setBusy(false);}
  }
  return <article className="border-b border-line py-5">
    <h3 className="break-words font-bold">{row.listing_title}</h3>
    <p className="mt-2 text-sm">{REPORT_REASONS[row.reason]}, {REPORT_STATUS[row.status]}</p>
    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{row.details}</p>
    <time dateTime={row.created_at} className="mt-2 block text-xs text-sub">{new Date(row.created_at).toLocaleString("ko-KR")}</time>
    {row.listing_id && <Link href={`/listings/${row.listing_id}`} className="inline-flex min-h-11 items-center text-sm underline">판매글 보기</Link>}
    {row.status === "pending" ? <>
      <label htmlFor={`decision-${row.id}`} className="mt-3 block text-sm font-bold">처리 사유</label>
      <textarea id={`decision-${row.id}`} disabled={busy} value={decision} onChange={e=>{setDecision(e.target.value);setError("");}} maxLength={2000} className="mt-2 min-h-24 w-full rounded border border-line bg-transparent p-3 text-base focus-visible:outline-2 focus-visible:outline-ink" />
      <div className="mt-3 flex gap-2">
        <button disabled={busy || !row.listing_id} onClick={()=>review("remove")} className="min-h-11 flex-1 rounded bg-accent px-3 text-sm font-bold text-white disabled:opacity-40">판매글 삭제</button>
        <button disabled={busy} onClick={()=>review("dismiss")} className="min-h-11 flex-1 rounded border border-line px-3 text-sm disabled:opacity-40">조치 없이 종결</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-point">{error}</p>}
    </> : <p className="mt-4 whitespace-pre-wrap break-words text-sm">처리 사유: {row.decision}</p>}
  </article>;
}
