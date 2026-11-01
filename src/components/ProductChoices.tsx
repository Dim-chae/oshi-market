"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export function ProductChoices({ products, value, onChange }: {
  products: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState(false);
  const ids = JSON.stringify(products.map((p) => p.id));

  useEffect(() => {
    let active = true;
    const productIds: string[] = JSON.parse(ids);
    if (!productIds.length) return;
    supabase.rpc("product_wish_counts", { p_ids: productIds }).then(({ data, error }) => {
      if (!active) return;
      setFailed(!!error);
      setCounts(error ? {} : Object.fromEntries(
        (data ?? []).map((row: { product_id: string; n: number }) => [row.product_id, Number(row.n)]),
      ));
    });
    return () => { active = false; };
  }, [ids]);

  return (
    <div className="border-b border-line py-2">
      {[...products, { id: "free", name: "직접 입력" }].map((product) => (
        <button key={product.id} type="button" aria-pressed={value === product.id}
          onClick={() => onChange(product.id)}
          className={`flex min-h-11 w-full items-center justify-between gap-3 py-2.5 text-left text-[15px] focus-visible:outline-2 ${value === product.id ? "font-bold" : "text-ink"}`}>
          <span className="min-w-0 break-words">{product.name}</span>
          <span className="flex shrink-0 items-center gap-2">
            {!failed && counts[product.id] > 0 && <span className="text-xs font-bold text-point">{counts[product.id]}명이 찾는 중</span>}
            {value === product.id && <span aria-hidden="true">✓</span>}
          </span>
        </button>
      ))}
      {failed && <p role="status" className="py-1 text-xs text-point">위시 수 조회 실패</p>}
    </div>
  );
}
