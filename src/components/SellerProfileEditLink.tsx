"use client";

import Link from "next/link";
import { useAuth } from "./useAuth";

export function SellerProfileEditLink({ userId }: { userId?: string }) {
  const user = useAuth();
  if (!userId || user?.id !== userId) return null;
  return <Link href="/me?v=profile" className="mt-4 inline-flex min-h-11 items-center justify-center rounded border border-line px-4 text-sm font-bold hover:bg-chip focus-visible:outline-2 focus-visible:outline-offset-2">프로필 설정</Link>;
}
