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

// 열면 전부 읽음 처리. 안 읽었던 건 이번 화면에서만 점으로 표시
export function NotificationList() {
  const user = useAuth();
  const [list, setList] = useState<Notification[] | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("notifications")
        .select("id, order_id, listing_id, title, body, read_at, created_at")
        .order("created_at", { ascending: false })
        .limit(50)
        .returns<Notification[]>();
      setList(data ?? []);
      await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .is("read_at", null);
    })();
  }, [user]);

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
  if (list === null) return null;

  return (
    <Card>
      {list.length === 0 ? (
        <p className="py-8 text-center text-sm text-sub">알림 없음</p>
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
    </Card>
  );
}
