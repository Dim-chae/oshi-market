"use client";

import { useEffect, useState } from "react";
import { useAuth } from "./useAuth";
import { supabase } from "@/lib/supabase";
import { parseTradeEligibility, type TradeEligibility } from "@/lib/trade-eligibility";

export function useTradeEligibility(enabled = true) {
  const user = useAuth();
  const userId = user?.id;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ userId: string; value: TradeEligibility | null }>();
  useEffect(() => {
    if (!enabled || !userId) return;
    let active = true;
    Promise.resolve(supabase.rpc("my_trade_eligibility")).then(({ data, error }) => {
      if (active) setResult({ userId, value: error ? null : parseTradeEligibility(data) });
    }).catch(() => { if (active) setResult({ userId, value: null }); });
    return () => { active = false; };
  }, [userId, attempt, enabled]);
  const current = result?.userId === userId ? result : undefined;
  return { user, loading: user === undefined || (!!user && !current),
    eligibility: current?.value ?? null, error: !!current && current.value === null,
    retry: () => { setResult(undefined); setAttempt(value => value + 1); } };
}
