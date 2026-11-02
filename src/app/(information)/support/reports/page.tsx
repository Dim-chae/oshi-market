"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/useAuth";
import { TopBar } from "@/components/TopBar";
import { supabase } from "@/lib/supabase";
import { REPORT_REASONS, REPORT_STATUS, type ListingReport } from "@/lib/listing-reports";

export default function MyReportsPage() {
  const user = useAuth();
  const [rows, setRows] = useState<ListingReport[] | null>(null);
  const [loadedUser, setLoadedUser] = useState("");
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    if (!user) return;
    try {
      const result = await supabase.from("listing_reports").select("id,listing_id,listing_title,reason,details,status,decision,created_at").eq("reporter_id",user.id).order("created_at",{ascending:false}).limit(100);
      if (result.error) setError(true);
      else { setError(false); setRows(result.data as ListingReport[]); setLoadedUser(user.id); }
    } catch { setError(true); }
  },[user]);
  useEffect(()=>{
    let active=true;
    void Promise.resolve().then(()=>{if(active)return load();});
    return ()=>{active=false;};
  },[load]);
  return <><TopBar title="내 신고 내역" backHref="/support" /><div className="w-full max-w-2xl self-center bg-card px-4 py-6">
    {user === null ? <Link href="/login?next=%2Fsupport%2Freports" className="inline-flex min-h-11 items-center text-sm underline">로그인</Link>
      : error ? <div role="alert"><p className="text-sm text-point">신고 내역 조회 실패</p><button onClick={load} className="min-h-11 text-sm underline">다시 시도</button></div>
      : user === undefined || loadedUser !== user.id || rows === null ? <p role="status" className="text-sm">불러오는 중</p>
      : rows.length === 0 ? <p className="text-sm text-sub">신고 내역 없음</p>
      : rows.map(r=><article key={r.id} className="border-b border-line py-5 first:pt-0">
        <p className="mb-2 text-sm font-bold">{REPORT_STATUS[r.status]}</p>
        <h2 className="break-words font-bold">{r.listing_title}</h2>
        <p className="mt-2 text-sm">{REPORT_REASONS[r.reason]}</p>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm">{r.details}</p>
        {r.decision && <p className="mt-4 whitespace-pre-wrap break-words border-t border-line pt-3 text-sm">처리 사유: {r.decision}</p>}
        <time dateTime={r.created_at} className="mt-3 block text-xs text-sub">{new Date(r.created_at).toLocaleDateString("ko-KR")}</time>
      </article>)}
  </div></>;
}
