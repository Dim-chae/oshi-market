"use client";

import { useState } from "react";
import { InterestGenres } from "./InterestGenres";
import { ListingCard } from "./ListingCard";
import type { FeedItem } from "@/lib/data";
import type { Franchise } from "@/lib/types";

// 장르 칩으로 거른 최신 매물 격자
export function HomeFeed({
  franchises,
  items,
}: {
  franchises: Franchise[];
  items: FeedItem[];
}) {
  const [genre, setGenre] = useState("");
  const shown = genre
    ? items.filter(
        ({ listing }) =>
          listing.franchiseName === genre ||
          listing.setFranchises.includes(genre),
      )
    : items;
  return (
    <>
      <div className="sticky top-0 z-10 bg-card px-4 py-3 md:static md:px-0">
        <InterestGenres all={franchises} selected={genre} onSelect={setGenre} />
      </div>
      <div className="bg-card px-4 pt-2 pb-8 md:px-0">
        {shown.length === 0 ? (
          <p className="py-16 text-center text-sm text-sub">매물 없음</p>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-5 md:gap-x-4">
            {shown.map((item) => (
              <ListingCard key={item.listing.id} item={item} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
