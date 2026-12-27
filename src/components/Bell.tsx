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
  const [badge, setBadge] = useState<{userId: string; count: number; enabled: boolean} | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    let sequence = 0;
    const load = async () => {
      const request = ++sequence;
      const [notices,prefs] = await Promise.all([
        supabase.from("notifications").select("id", {count:"exact",head:true}).is("read_at",null),
        supabase.from("notification_preferences").select("unread_badge").eq("user_id",user.id).maybeSingle(),
      ]);
      if(active && request === sequence) setBadge({userId:user.id,count:notices.count??0,enabled:!prefs.error && (prefs.data?.unread_badge??true)});
    };
    void load();
    window.addEventListener("oshi-notification-preferences",load);
    return () => {active=false;window.removeEventListener("oshi-notification-preferences",load);};
  }, [user, path]);

  if (!user) return null;
  const count=badge?.userId===user.id&&badge.enabled?badge.count:0;
  return (
    <Link href="/notifications" aria-label="알림" className="relative flex size-11 items-center justify-center text-ink">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-6"
        aria-hidden="true"
      >
        <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
        <path d="M10 20.5a2 2 0 0 0 4 0" />
      </svg>
      {count > 0 && (
        <span className="absolute top-1.5 right-0.5 min-w-4 rounded-full bg-point px-1 text-center text-2xs leading-4 font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
