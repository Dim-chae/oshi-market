import Link from "next/link";
import { Thumb } from "./Thumb";
import { CardWish } from "./CardWish";
import { timeAgo, won } from "@/lib/format";
import type { FeedItem } from "@/lib/data";

// 매물마다 판매자가 올린 사진과 개별 가격을 표시한다. 가격과 등록 경과를 한 줄에, 이름과 장르는 그 아래.
export function ListingCard({ item, showFranchise = false }: { item: FeedItem; showFranchise?: boolean }) {
  const { listing, name } = item;
  return (
    <div className="relative min-w-0">
      <Link href={`/listings/${listing.id}`} data-listing-id={listing.id} className="group flex min-w-0 flex-col focus-visible:outline-2 focus-visible:outline-offset-2">
        <Thumb src={listing.photos[0]} type={listing.goodsType} className="aspect-square w-full rounded" />
        <span className="mt-2.5 flex items-baseline justify-between gap-2">
          <span data-item-price className="text-base font-bold leading-5 tabular-nums">{won(listing.price)}</span>
          <span data-item-ago suppressHydrationWarning className="shrink-0 text-2xs text-sub">{timeAgo(listing.createdAt)}</span>
        </span>
        <h3 className="mt-1 truncate text-meta leading-5" title={name}>{name}</h3>
        {showFranchise && <span data-item-franchise className="mt-0.5 truncate text-xs leading-4 text-sub">{listing.franchiseName || "\u00a0"}</span>}
      </Link>
      {listing.productId && <div className="absolute inset-x-0 top-0 aspect-square pointer-events-none [&>*]:pointer-events-auto"><CardWish productId={listing.productId} name={name} franchise={listing.franchiseName} /></div>}
    </div>
  );
}

export function ListingGrid({ items, showFranchise = false }: { items: FeedItem[]; showFranchise?: boolean }) {
  return <div className="grid grid-cols-2 gap-x-2.5 gap-y-7 md:grid-cols-4 md:gap-x-4 md:gap-y-10">
    {items.map(item => <ListingCard key={item.listing.id} item={item} showFranchise={showFranchise} />)}
  </div>;
}
