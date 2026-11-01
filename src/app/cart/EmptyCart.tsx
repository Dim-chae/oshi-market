"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ListingCard } from "@/components/ListingCard";
import { getFeed, type FeedItem } from "@/lib/data";

// 빈 장바구니: 가운데 안내 + 아래 최근 등록 매물
export function EmptyCart() {
  const [items, setItems] = useState<FeedItem[]>([]);
  useEffect(() => {
    getFeed({ limit: 10 }).then(setItems);
  }, []);
  return (
    <>
      <div className="flex flex-col items-center gap-4 bg-card py-16">
        <p className="text-lg font-bold">담은 상품 없음</p>
        <Link
          href="/"
          className="rounded border border-line px-6 py-2.5 text-sm font-bold"
        >
          둘러보기
        </Link>
      </div>
      {items.length > 0 && (
        <section className="mt-2 bg-card px-4 pt-5 pb-8 md:mt-0 md:px-0">
          <h2 className="mb-3 text-base font-bold">최근 등록</h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-5 md:gap-x-4">
            {items.map((item) => (
              <ListingCard key={item.listing.id} item={item} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
