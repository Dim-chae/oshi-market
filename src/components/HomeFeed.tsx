"use client";

import { useEffect, useState } from "react";
import { useAuth } from "./useAuth";
import { useInterests } from "./useInterests";
import { supabase } from "@/lib/supabase";
import { type WishSignal } from "@/lib/recommendations";
import { InterestGenres } from "./InterestGenres";
import { ItemGrid } from "./ItemCard";
import { recommendCatalogItems, selectCatalogItems, type CatalogItem } from "@/lib/item-catalog";
import type { Franchise } from "@/lib/types";

// 추천은 관심 장르로, 신규 등록은 모든 장르로 보여준다
export function HomeFeed({
  franchises,
  items,
}: {
  franchises: Franchise[];
  items: CatalogItem[];
}) {
  const [genre, setGenre] = useState("");
  const user = useAuth();
  const [interests] = useInterests();
  const [signals, setSignals] = useState<{ userId: string; wishes: WishSignal[]; sellerId?: string } | null>(null);
  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      supabase.from("wishes").select("product_id, franchise, keyword").eq("user_id", user.id),
      supabase.from("sellers").select("id").eq("user_id", user.id).maybeSingle(),
    ]).then(([w, s]) => { if (active) setSignals({ userId: user.id, wishes: w.data ?? [], sellerId: s.data?.id }); });
    return () => { active = false; };
  }, [user]);
  const personal = signals?.userId === user?.id ? signals : null;
  const names = (interests ?? []).map((n) => franchises.find((f) => f.id === n)?.name ?? n);
  const candidates = genre ? items.filter(item => item.franchise === genre) : items;
  const recommended = recommendCatalogItems(candidates, names, personal?.wishes ?? [], personal?.sellerId);
  const newest = selectCatalogItems(items.filter(i => !i.isSet && i.offerCount > 0)).slice(0, 60);
  const sets = selectCatalogItems(items.filter(i => i.isSet)).slice(0, 20);
  const grid = (list: CatalogItem[], empty: string, showFranchise = true) => list.length ? <ItemGrid items={list} showFranchise={showFranchise} /> : <p className="py-10 text-center text-sm text-sub">{empty}</p>;
  return <>
    <section aria-labelledby="home-recommended" className="bg-card px-4 pt-5 pb-8 md:px-0">
      <h1 id="home-recommended" className="mb-3 text-lg font-bold">추천 상품</h1>
      <div className="mb-4"><InterestGenres all={franchises} selected={genre} onSelect={setGenre} /></div>
      {grid(recommended, "추천 상품 없음", !genre)}
    </section>
    <section aria-labelledby="home-newest" className="mt-2 grow bg-card px-4 pt-5 pb-8 md:mt-0 md:border-t md:border-line md:px-0">
      <h2 id="home-newest" className="mb-4 text-lg font-bold">최근 매물 등록 상품</h2>
      {grid(newest, "최근 매물 등록 상품 없음")}
    </section>
    {sets.length > 0 && <section aria-label="세트·일괄" className="bg-card px-4 py-6 md:border-t md:border-line md:px-0"><h2 className="mb-4 text-lg font-bold">세트·일괄</h2><ItemGrid items={sets} showFranchise /></section>}
  </>;
}
