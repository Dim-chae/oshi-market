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

  if (user === null)
    return (
      <Link
        href={`/login?next=/products/${productId}`}
        className="text-[13px] text-sub underline"
      >
        위시 추가
      </Link>
    );
  if (wishId === undefined) return null;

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
      className={`rounded border px-3 py-1.5 text-[13px] ${wishId ? "border-ink font-bold" : "border-line text-sub"}`}
    >
      {wishId ? "위시 ✓" : "위시 추가"}
    </button>
  );
}
