"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { hangulIncludes } from "@/lib/hangul";

type PendingGenre = { id: string; name: string; created_at: string };
type Genre = { id: string; name: string; aliases: string[] };

export function AdminGenres() {
  const [requests, setRequests] = useState<PendingGenre[]>([]);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const [queue, list] = await Promise.all([
      supabase.from("genre_requests").select("id, name, created_at").eq("status", "pending").order("created_at"),
      supabase.from("franchises").select("id, name, aliases").order("name"),
    ]);
    if (queue.error || list.error) setError("장르 요청 조회 실패");
    else { setError(""); setRequests(queue.data ?? []); setGenres(list.data ?? []); }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);
  return <section aria-label="장르 등록 요청" className="px-4 py-4 md:px-0">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-base font-bold">장르 등록 요청 {requests.length}</h2>
      <button disabled={loading} onClick={() => { setLoading(true); void load(); }} className="min-h-11 px-2 text-sm underline disabled:opacity-40">새로고침</button>
    </div>
    {loading && <p role="status" className="py-8 text-sm">불러오는 중</p>}
    {error && <p role="alert" className="py-4 text-sm text-point">{error}</p>}
    {!loading && !error && requests.length === 0 && <p className="py-10 text-center text-sm">장르 요청 없음</p>}
    {!loading && !error && requests.map((request) => <GenreReview key={request.id} request={request} genres={genres} onDone={load} />)}
  </section>;
}

function GenreReview({ request, genres, onDone }: { request: PendingGenre; genres: Genre[]; onDone: () => Promise<void> }) {
  const [name, setName] = useState(request.name);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  async function review(action: "approve" | "link" | "reject", target?: Genre) {
    if (running.current) return;
    const title = action === "approve" ? `‘${name.trim()}’ 장르 승인?` : action === "link" ? `‘${target!.name}’에 연결?` : "장르 요청 거절?";
    if (!window.confirm(title)) return;
    running.current = true; setBusy(true); setError("");
    try {
      const { error } = await supabase.rpc("review_genre_request", {
        p_id: request.id, p_action: action,
        p_name: action === "approve" ? name.trim() : null, p_into: target?.id ?? null,
      });
      if (error) setError(error.message.includes("genre exists") ? "이미 등록된 이름 · 기존 장르에 연결" : "처리 실패 · 새로고침 후 재확인");
      else await onDone();
    } catch { setError("처리 실패 · 다시 시도"); }
    finally { running.current = false; setBusy(false); }
  }
  const targets = query.trim() ? genres.filter((g) => [g.name, ...(g.aliases ?? [])].some((n) => hangulIncludes(n, query.trim()))).slice(0, 5) : [];
  return <article className="border-b border-line py-5">
    <h3 className="break-words text-sm">요청 이름: {request.name}</h3>
    <label htmlFor={`genre-${request.id}`} className="mt-3 block text-sm font-bold">정식 장르 이름</label>
    <input id={`genre-${request.id}`} maxLength={80} disabled={busy} value={name} onChange={(e) => setName(e.target.value)}
      className="mt-1 min-h-11 w-full border-b border-line bg-transparent text-[15px] outline-none focus:border-ink" />
    <div className="mt-3 flex gap-2">
      <button disabled={busy || !name.trim() || name.trim().length > 80} onClick={() => review("approve")} className="min-h-11 flex-1 rounded bg-accent px-3 text-sm font-bold text-white disabled:opacity-40">장르 승인</button>
      <button disabled={busy} onClick={() => review("reject")} className="min-h-11 flex-1 rounded bg-chip px-3 text-sm disabled:opacity-40">거절</button>
    </div>
    <label htmlFor={`target-${request.id}`} className="mt-4 block text-sm font-bold">기존 장르에 연결</label>
    <input id={`target-${request.id}`} disabled={busy} value={query} onChange={(e) => setQuery(e.target.value)}
      className="mt-1 min-h-11 w-full border-b border-line bg-transparent text-[15px] outline-none focus:border-ink" />
    {targets.map((target) => <button key={target.id} disabled={busy} onClick={() => review("link", target)}
      className="flex min-h-11 w-full items-center justify-between gap-3 border-b border-line text-left text-sm disabled:opacity-40">
      <span className="min-w-0 break-words">{target.name}</span><span className="shrink-0 font-bold">연결</span>
    </button>)}
    {error && <p role="alert" className="mt-2 text-sm text-point">{error}</p>}
  </article>;
}
