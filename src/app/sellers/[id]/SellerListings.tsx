"use client";

import { useState } from "react";
import { ListingCard } from "@/components/ListingCard";
import type { FeedItem } from "@/lib/data";

// 판매자 매물: 이 판매자가 파는 장르만 칩으로
export function SellerListings({ items }: { items: FeedItem[] }) {
  const [genre, setGenre] = useState("");
  const counts = new Map<string, number>();
  for (const { listing } of items)
    counts.set(
      listing.franchiseName,
      (counts.get(listing.franchiseName) ?? 0) + 1,
    );
  const genres = [...counts].sort((a, b) => b[1] - a[1]);
  const shown = genre
    ? items.filter(({ listing }) => listing.franchiseName === genre)
    : items;

  return (
    <>
      {genres.length > 1 && (
        <div className="mb-4 flex gap-1.5 overflow-x-auto">
          {[["", items.length] as const, ...genres].map(([name, n]) => (
            <button
              key={name || "all"}
              type="button"
              onClick={() => setGenre(name)}
              className={`shrink-0 rounded px-3.5 py-1.5 text-[13px] ${
                name === genre ? "bg-ink font-bold text-white" : "bg-chip"
              }`}
            >
              {name || "전체"} {n}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="py-12 text-center text-sm text-sub">
          판매 중인 매물 없음
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-5 md:gap-x-4">
          {shown.map((item) => (
            <ListingCard key={item.listing.id} item={item} />
          ))}
        </div>
      )}
    </>
  );
}
