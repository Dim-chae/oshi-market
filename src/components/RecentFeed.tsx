"use client";

import Link from "next/link";
import { FreeListings } from "./FreeListings";
import { Thumb } from "./Thumb";
import { useInterests } from "./useInterests";
import { won } from "@/lib/format";
import type { Franchise, Listing, ProductSummary } from "@/lib/types";

// 최근 등록: 관심 장르가 있으면 그 장르만
export function RecentFeed({
  franchises,
  recent,
  free,
}: {
  franchises: Franchise[];
  recent: ProductSummary[];
  free: Listing[];
}) {
  const [interests] = useInterests();
  if (interests === null) return null;
  const all = interests.length === 0;
  const nameOf = new Map(franchises.map((f) => [f.id, f.name]));
  const products = recent
    .filter(
      (s) => all || interests.includes(nameOf.get(s.product.franchiseId) ?? ""),
    )
    .slice(0, 12);
  const listings = free
    .filter(
      (l) =>
        all ||
        interests.includes(l.franchiseName ?? "") ||
        l.setFranchises.some((f) => interests.includes(f)),
    )
    .slice(0, 5);

  if (products.length + listings.length === 0)
    return (
      <p className="py-6 text-center text-sm text-sub">관심 장르 매물 없음</p>
    );

  return (
    <>
      <div className="grid grid-cols-3 gap-2.5 md:grid-cols-6 md:gap-4">
        {products.map(({ product, minPrice, photo }, i) => (
          <Link
            key={product.id}
            href={`/products/${product.id}`}
            className={`flex-col gap-1.5 ${i < 6 ? "flex" : "hidden md:flex"}`}
          >
            <Thumb
              src={photo}
              type={product.type}
              className="aspect-square w-full rounded"
            />
            <span className="line-clamp-2 text-[13px]">{product.name}</span>
            {minPrice !== null && (
              <span className="text-[13px] font-bold">{won(minPrice)}</span>
            )}
          </Link>
        ))}
      </div>
      {listings.length > 0 && (
        <div className="mt-3">
          <FreeListings listings={listings} />
        </div>
      )}
    </>
  );
}
