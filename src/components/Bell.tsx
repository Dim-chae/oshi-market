"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./useAuth";

// 안 읽은 알림 수. 페이지 옮길 때마다 다시 센다
export function Bell() {
  const user = useAuth();
  const path = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null)
      .then(({ count }) => setCount(count ?? 0));
  }, [user, path]);

  if (!user) return null;
  return (
    <Link href="/notifications" aria-label="알림" className="relative text-ink">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-6"
        aria-hidden="true"
      >
        <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
        <path d="M10 20.5a2 2 0 0 0 4 0" />
      </svg>
      {count > 0 && (
        <span className="absolute -top-1 -right-1.5 min-w-4 rounded-full bg-point px-1 text-center text-[10px] leading-4 font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
