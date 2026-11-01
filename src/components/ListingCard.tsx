import Link from "next/link";
import { Thumb } from "./Thumb";
import { won } from "@/lib/format";
import type { FeedItem } from "@/lib/data";

export function ago(iso: string) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 60) return `${Math.max(1, min)}분 전`;
  if (min < 60 * 24) return `${Math.floor(min / 60)}시간 전`;
  return `${Math.floor(min / 60 / 24)}일 전`;
}

// 격자 카드: 사진 → 가격 → 이름 두 줄 → 시간
export function ListingCard({ item }: { item: FeedItem }) {
  const { listing, name } = item;
  return (
    <Link href={`/listings/${listing.id}`} className="flex min-w-0 flex-col">
      <Thumb
        src={listing.photos[0]}
        type={listing.goodsType}
        className="aspect-square w-full rounded"
      />
      <span className="mt-2 text-[15px] font-bold">{won(listing.price)}</span>
      <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug">
        {name}
      </span>
      <span className="mt-1 text-xs text-sub">{ago(listing.createdAt)}</span>
    </Link>
  );
}
