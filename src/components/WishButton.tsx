"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./useAuth";

// 상품 페이지: 이 상품을 위시에 넣고 빼기 (매물 올라오면 알림)
export function WishButton({
  productId,
  productName,
  franchise,
}: {
  productId: string;
  productName: string;
  franchise: string;
}) {
  const controlClass = "inline-flex size-11 shrink-0 items-center justify-center rounded text-ink/70 hover:bg-chip hover:text-ink focus-visible:outline-2";
  const user = useAuth();
  const [wishId, setWishId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("wishes")
      .select("id")
      .eq("product_id", productId)
      .maybeSingle()
      .then(({ data }) => setWishId(data?.id ?? null));
  }, [user, productId]);

  const label = wishId ? "위시 ✓" : "위시 추가";
  const icon = <><svg aria-hidden="true" viewBox="0 0 24 24" fill={wishId ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-6"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg><span className="sr-only">{label}</span></>;

  if (user === null)
    return (
      <Link
        href={`/login?next=/products/${productId}`}
        className={controlClass}
        title="위시 추가"
      >
        {icon}
      </Link>
    );
  if (wishId === undefined) return <button type="button" disabled className={`${controlClass} disabled:opacity-50`} title="위시 추가">{icon}</button>;

  async function toggle() {
    if (wishId) {
      await supabase.from("wishes").delete().eq("id", wishId);
      setWishId(null);
    } else {
      const { data } = await supabase
        .from("wishes")
        .insert({
          user_id: user!.id,
          franchise,
          keyword: productName,
          product_id: productId,
        })
        .select("id")
        .single();
      setWishId(data?.id ?? null);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={Boolean(wishId)}
      title={label}
      className={controlClass}
    >
      {icon}
    </button>
  );
}
