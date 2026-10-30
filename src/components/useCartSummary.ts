"use client";

import { useEffect, useState } from "react";
import { getCartLines } from "@/lib/data";
import { summarizeCart, type CartLine, type CartSummary } from "@/lib/pricing";
import { useCart } from "./CartProvider";

export function useCartSummary(): { cart: CartSummary; loading: boolean } {
  const { ids } = useCart();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loading, setLoading] = useState(true);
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

  return { cart: summarizeCart(lines), loading };
}
