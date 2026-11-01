import Link from "next/link";
import { GradeChips } from "./GradeChips";
import { Thumb } from "./Thumb";
import { won } from "@/lib/format";
import type { Listing } from "@/lib/types";

// 카탈로그에 안 묶인 자유 매물 한 줄
export function ListingRow({ listing }: { listing: Listing }) {
  return (
    <Link
      href={`/listings/${listing.id}`}
      className="flex items-center gap-3 border-b border-chip py-3 last:border-b-0"
    >
      <Thumb
        src={listing.photos[0]}
        type={listing.goodsType}
        className="size-16 shrink-0 rounded"
      />
      <div className="flex min-w-0 grow flex-col gap-1">
        <span className="line-clamp-2 text-sm">
          {listing.isSet && (
            <span className="mr-1 rounded bg-point-soft px-1.5 py-0.5 text-[11px] font-bold text-point">
              세트
            </span>
          )}
          {listing.title}
        </span>
        <span className="text-[15px] font-bold">
          {won(listing.price)}
          {listing.quantity > 1 && (
            <span className="ml-1.5 text-xs font-normal text-sub">
              {listing.quantity}개
            </span>
          )}
        </span>
        <GradeChips listing={listing} />
      </div>
    </Link>
  );
}
