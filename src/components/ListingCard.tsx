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

// 매물마다 판매자가 올린 사진과 개별 가격을 표시한다.
export function ListingCard({ item, showFranchise = false }: { item: FeedItem; showFranchise?: boolean }) {
  const { listing, name } = item;
  return (
    <Link href={`/listings/${listing.id}`} data-listing-id={listing.id} className="flex min-w-0 flex-col">
      <Thumb
        src={listing.photos[0]}
        type={listing.goodsType}
        className="aspect-square w-full rounded"
      />
      {showFranchise && <span data-item-franchise className="mt-2 truncate text-xs text-sub">{listing.franchiseName || "\u00a0"}</span>}
      <h3 className="mt-2 truncate text-sm leading-5" title={name}>
        {name}
      </h3>
      <span className="mt-1 text-[15px] font-bold">{won(listing.price)}</span>
      <span className="mt-1 text-xs text-sub">{ago(listing.createdAt)}</span>
    </Link>
  );
}

export function ListingGrid({ items, showFranchise = false }: { items: FeedItem[]; showFranchise?: boolean }) {
  return <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-5">
    {items.map(item => <ListingCard key={item.listing.id} item={item} showFranchise={showFranchise} />)}
  </div>;
}
