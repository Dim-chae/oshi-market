"use client";

import Link from "next/link";
import { useAuth } from "./useAuth";

export function SellerProfileEditLink({ userId }: { userId?: string }) {
  const user = useAuth();
  if (!userId || user?.id !== userId) return null;
  return <Link href="/me?v=profile" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded text-sm underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-4">
      <path d="m15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15l-1 6Z" />
    </svg>
    프로필 설정
  </Link>;
}
