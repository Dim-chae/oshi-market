"use client";

import { useEffect, useState } from "react";
import { useAuth } from "./useAuth";
import { useInterests } from "./useInterests";
import { supabase } from "@/lib/supabase";
import { recommendListings, type WishSignal } from "@/lib/recommendations";
import { InterestGenres } from "./InterestGenres";
import { ListingGrid } from "./ListingCard";
import { CatalogBetaLink } from "./CatalogBetaLink";
import { selectMarketplaceListings } from "@/lib/marketplace";
import type { FeedItem } from "@/lib/data";
import type { Franchise } from "@/lib/types";

// 추천은 관심 장르로, 신규 등록은 모든 장르로 보여준다
export function HomeFeed({
  franchises,
  items,
}: {
  franchises: Franchise[];
  items: FeedItem[];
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
  const candidates = selectMarketplaceListings(items, { franchise: genre || undefined });
  const recommended = recommendListings(candidates, names, personal?.wishes ?? [], personal?.sellerId);
  const newest = selectMarketplaceListings(items).slice(0, 60);
  const grid = (list: FeedItem[], empty: string, showFranchise = true) => list.length ? <ListingGrid items={list} showFranchise={showFranchise} /> : <p className="py-10 text-center text-sm text-sub">{empty}</p>;
  return <>
    <section aria-labelledby="home-recommended" className="bg-card px-4 pt-5 pb-8 md:px-0">
      <div className="mb-3 flex items-center justify-between gap-3"><h1 id="home-recommended" className="text-lg font-bold">추천 매물</h1><CatalogBetaLink /></div>
      <div className="mb-4"><InterestGenres all={franchises} selected={genre} onSelect={setGenre} /></div>
      {grid(recommended, "추천 매물 없음", !genre)}
    </section>
    <section aria-labelledby="home-newest" className="mt-2 grow bg-card px-4 pt-5 pb-8 md:mt-0 md:border-t md:border-line md:px-0">
      <h2 id="home-newest" className="mb-4 text-lg font-bold">최근 등록 매물</h2>
      {grid(newest, "최근 등록 매물 없음")}
    </section>
  </>;
}
