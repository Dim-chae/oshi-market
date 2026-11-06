"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/Card";
import { useAuth } from "@/components/useAuth";
import { supabase } from "@/lib/supabase";

type Notification = {
  id: string;
  order_id: string | null;
  listing_id: string | null;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
};

function ago(iso: string) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  if (min < 60 * 24) return `${Math.floor(min / 60)}시간 전`;
  return `${Math.floor(min / 60 / 24)}일 전`;
}

// 조회한 알림만 읽음 처리. 이번 화면에서는 미확인 표시를 유지한다.
export function NotificationList() {
  const user = useAuth();
  const [list, setList] = useState<Notification[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [readError, setReadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      setLoadError(false);
      setReadError(false);
      setList(null);
      let notifications: Notification[];
      try {
        const { data, error } = await supabase
          .from("notifications")
          .select("id, order_id, listing_id, title, body, read_at, created_at")
          .order("created_at", { ascending: false })
          .range(page * 50, page * 50 + 49)
          .returns<Notification[]>();
        if (error || !data) throw Error("notifications lookup failed");
        notifications = data;
      } catch {
        if (active) setLoadError(true);
        return;
      }
      if (!active) return;
      setList(notifications);
      const unreadIds = notifications.filter(item => !item.read_at).map(item => item.id);
      if (!unreadIds.length) return;
      try {
        const { error } = await supabase
          .from("notifications")
          .update({ read_at: new Date().toISOString() })
          .in("id", unreadIds)
          .is("read_at", null);
        if (active) setReadError(!!error);
      } catch {
        if (active) setReadError(true);
      }
    })();
    return () => { active = false; };
  }, [user, attempt, page]);

  if (user === undefined) return null;
  if (user === null) {
    return (
      <Card className="text-center">
        <p className="mb-3 text-sm">로그인이 필요합니다</p>
        <Link
          href="/login?next=/notifications"
          className="inline-block rounded bg-accent px-6 py-3 font-bold text-white"
        >
          로그인하기
        </Link>
      </Card>
    );
  }
  if (loadError) return <Card className="text-center">
    <p role="alert" className="text-sm text-point">알림 조회 실패</p>
    <button type="button" className="mt-3 min-h-11 px-4 text-sm underline" onClick={() => setAttempt(value => value + 1)}>다시 조회</button>
  </Card>;
  if (list === null) return <Card><p role="status" className="py-8 text-center text-sm text-sub">알림 조회 중</p></Card>;

  return (
    <Card>
      {readError && <div className="mb-3">
        <p role="alert" className="text-sm text-point">읽음 처리 실패</p>
        <button type="button" className="min-h-11 text-sm underline" onClick={() => setAttempt(value => value + 1)}>다시 조회</button>
      </div>}
      {list.length === 0 ? (
        <p className="py-8 text-center text-sm text-sub">{page ? "이전 알림 없음" : "알림 없음"}</p>
      ) : (
        list.map((n) => (
          <Link
            key={n.id}
            href={
              n.order_id
                ? `/orders/${n.order_id}`
                : n.listing_id
                  ? `/listings/${n.listing_id}`
                  : "#"
            }
            className="flex items-start gap-2.5 border-b border-chip py-3 last:border-b-0"
          >
            <span
              className={`mt-1.5 size-1.5 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-point"}`}
            />
            <div className="flex min-w-0 grow flex-col gap-0.5">
              <span className="text-sm font-bold">{n.title}</span>
              {n.body && (
                <span className="whitespace-pre-wrap break-words text-[13px] text-sub">{n.body}</span>
              )}
            </div>
            <span className="shrink-0 text-xs text-sub">
              {ago(n.created_at)}
            </span>
          </Link>
        ))
      )}
      {(page > 0 || list.length === 50) && <nav aria-label="알림 페이지" className="mt-4 flex justify-between gap-4">
        <button type="button" disabled={page === 0} onClick={() => setPage(value => value - 1)} className="min-h-11 px-2 text-sm underline disabled:opacity-40">최근 알림</button>
        <button type="button" disabled={list.length < 50} onClick={() => setPage(value => value + 1)} className="min-h-11 px-2 text-sm underline disabled:opacity-40">이전 알림</button>
      </nav>}
    </Card>
  );
}
