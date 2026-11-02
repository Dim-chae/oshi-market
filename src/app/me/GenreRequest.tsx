"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Request = { id: string; status: "pending" | "approved" | "rejected"; franchise_id: string | null };

export function GenreRequest({ userId, name, onSelect }: {
  userId: string; name: string; onSelect: (id?: string) => Promise<void>;
}) {
  const [request, setRequest] = useState<Request | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from("genre_requests")
      .select("id, status, franchise_id").eq("user_id", userId)
      .eq("normalized_name", name.replace(/\s+/g, "").toLowerCase())
      .order("created_at", { ascending: false }).limit(1).maybeSingle<Request>();
    setRequest(data);
    setError(error ? "요청 상태 조회 실패" : "");
    setLoading(false);
  }, [userId, name]);
  useEffect(() => { void load(); }, [load]);

  async function send() {
    if (running.current || loading || name.trim().length > 80) return;
    running.current = true; setBusy(true); setError("");
    try {
      const { data, error } = await supabase.rpc("request_genre", { p_name: name });
      if (error) {
        setError(error.message.includes("genre exists") ? "이미 등록된 장르 · 목록 새로고침" : "장르 요청 실패 · 다시 시도");
      } else setRequest({ id: data, status: "pending", franchise_id: null });
    } catch { setError("장르 요청 실패 · 다시 시도"); }
    finally { running.current = false; setBusy(false); }
  }
  return <div className="mt-3 border-b border-line pb-4">
    {loading ? <p role="status" className="py-3 text-sm">요청 상태 확인 중</p> :
      request?.status === "pending" ? <p role="status" className="py-3 text-sm">장르 검토 중</p> :
      request?.status === "approved" ? <button type="button" onClick={() => onSelect(request.franchise_id!)} className="min-h-11 w-full rounded border border-line px-3 text-sm focus-visible:outline-2">등록된 장르 선택</button> : <>
        {request?.status === "rejected" && <p className="mb-2 text-sm">장르 등록 요청 거절</p>}
        <button type="button" disabled={busy || name.trim().length > 80} onClick={send}
          className="min-h-11 w-full rounded border border-line px-3 text-sm disabled:opacity-40 focus-visible:outline-2">
          {busy ? "요청 중…" : `‘${name}’ 장르 등록 요청`}
        </button>
        {name.trim().length > 80 && <p className="mt-2 text-xs text-point">장르 이름 80자 이내</p>}
      </>}
    {error && <div role="alert" className="mt-2 text-sm text-point">
      <p>{error}</p>
      <button type="button" disabled={busy} onClick={() => { setLoading(true); void load(); }} className="min-h-11 px-2 text-ink underline">다시 조회</button>
      <button type="button" onClick={() => onSelect()} className="min-h-11 px-2 text-ink underline">장르 목록 새로고침</button>
    </div>}
  </div>;
}
