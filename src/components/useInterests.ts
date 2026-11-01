"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./useAuth";

const KEY = "oshi-interests";
const EVENT = "oshi-interests";

// 관심 장르 이름 목록. 로그인하면 sellers.interests, 아니면 브라우저. null = 불러오는 중
// 홈의 장르 칸과 최근 등록이 같이 쓰므로 저장하면 이벤트로 알린다
export function useInterests(): [
  string[] | null,
  (next: string[]) => Promise<void>,
] {
  const user = useAuth();
  const [names, setNames] = useState<string[] | null>(null);

  useEffect(() => {
    let local: string[] = [];
    try {
      local = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    } catch {}
    if (user === undefined) return;
    if (!user) setNames(local);
    else
      supabase
        .from("sellers")
        .select("interests")
        .eq("user_id", user.id)
        .single()
        .then(({ data }) =>
          setNames(data?.interests?.length ? data.interests : local),
        );
    const onChange = (e: Event) =>
      setNames((e as CustomEvent<string[]>).detail);
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, [user]);

  const save = useCallback(
    async (next: string[]) => {
      window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      if (user)
        await supabase
          .from("sellers")
          .update({ interests: next })
          .eq("user_id", user.id);
    },
    [user],
  );

  return [names, save];
}
