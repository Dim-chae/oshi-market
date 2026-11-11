"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getCartLines } from "@/lib/data";
import { summarizeCart, type CartLine, type PaymentMethod } from "@/lib/pricing";
import { useCart } from "./CartProvider";

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function useCartSummary({ payment = "direct" }: { payment?: PaymentMethod } = {}) {
  const { ids, ship } = useCart();
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; lines: CartLine[]; error: string }>();
  const idsKey = JSON.stringify(ids);
  const key = `${revision}:${idsKey}`;
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    getCartLines(JSON.parse(idsKey)).then(
      (lines) => { if (!cancelled) setResult({ key, lines, error: "" }); },
      () => { if (!cancelled) setResult({ key, lines: [], error: "장바구니 조회 실패" }); },
    );
    return () => { cancelled = true; };
  }, [ready, idsKey, key]);
  const current = ready && result?.key === key ? result : undefined;
  const lines = current?.lines ?? [];
  return {
    cart: summarizeCart(lines, { ship, payment }),
    loading: !current,
    error: current?.error ?? "",
    retry: () => setRevision((n) => n + 1),
    unavailableIds: current && !current.error ? ids.filter((id) => !lines.some((line) => line.listing.id === id)) : [],
  };
}
