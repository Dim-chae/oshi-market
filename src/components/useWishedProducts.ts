"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./useAuth";

// 카드마다 조회하지 않도록 로그인 사용자의 위시 상품 ID를 한 번만 불러와 공유한다.
type Wishes = Map<string, string>; // productId → wish id
let cache: { userId: string; wishes: Promise<Wishes> } | null = null;
const listeners = new Set<() => void>();

function load(userId: string) {
  if (cache?.userId !== userId) {
    cache = {
      userId,
      wishes: Promise.resolve(supabase.from("wishes").select("id, product_id").eq("user_id", userId))
        .then(({ data }) => new Map((data ?? []).filter(row => row.product_id).map(row => [row.product_id as string, row.id as string]))),
    };
  }
  return cache.wishes;
}

export function useWishedProducts() {
  const user = useAuth();
  const [wishes, setWishes] = useState<Wishes | null>(null);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const refresh = () => void load(user.id).then(map => { if (active) setWishes(new Map(map)); });
    refresh();
    listeners.add(refresh);
    return () => { active = false; listeners.delete(refresh); };
  }, [user]);

  async function toggle(productId: string, keyword: string, franchise: string) {
    if (!user) return;
    const map = await load(user.id);
    const existing = map.get(productId);
    if (existing) {
      const { error } = await supabase.from("wishes").delete().eq("id", existing);
      if (!error) map.delete(productId);
    } else {
      const { data } = await supabase.from("wishes").insert({ user_id: user.id, franchise, keyword, product_id: productId }).select("id").single();
      if (data?.id) map.set(productId, data.id);
    }
    listeners.forEach(listener => listener());
  }

  return { user, wishes: user ? wishes : null, toggle };
}
