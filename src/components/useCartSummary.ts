"use client";

import { useEffect, useState } from "react";
import { getCartLines } from "@/lib/data";
import { summarizeCart, type CartLine, type CartSummary, type PaymentMethod } from "@/lib/pricing";
import { supabase } from "@/lib/supabase";
import type { StoreChain } from "@/lib/types";
import { useCart } from "./CartProvider";
import { useAuth } from "./useAuth";

export function useCartSummary({ payment }: { payment?: PaymentMethod } = {}): {
  cart: CartSummary;
  loading: boolean;
  // 구매자가 MY에서 고른 받을 편의점
  preferred?: StoreChain;
} {
  const { ids, ship } = useCart();
  const user = useAuth();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [preferred, setPreferred] = useState<StoreChain>();
  const key = ids.join(",");

  useEffect(() => {
    let cancelled = false;
    getCartLines(key ? key.split(",") : []).then((result) => {
      if (cancelled) return;
      setLines(result);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  // 로그인했으면 선호 편의점을 기본으로
  useEffect(() => {
    if (!user) return;
    supabase
      .from("sellers")
      .select("preferred_store")
      .eq("user_id", user.id)
      .single()
      .then(({ data }) => setPreferred(data?.preferred_store ?? undefined));
  }, [user]);

  return { cart: summarizeCart(lines, { ship, payment }), loading, preferred };
}
