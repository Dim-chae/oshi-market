import Link from "next/link";
import { ListingRow } from "./ListingRow";
import { Thumb } from "./Thumb";
import { won } from "@/lib/format";
import type { Listing } from "@/lib/types";

// 자유 매물 중 이름이 똑같은 건 한 줄로 묶어 시세처럼 보여준다
export function FreeListings({ listings }: { listings: Listing[] }) {
  const byTitle = new Map<string, Listing[]>();
  for (const l of listings) {
    const key = l.isSet ? `set:${l.id}` : `${l.franchiseName}\u0000${l.title}`;
    byTitle.set(key, [...(byTitle.get(key) ?? []), l]);
  }

  return [...byTitle.values()].map((group) => {
    if (group.length === 1)
      return <ListingRow key={group[0].id} listing={group[0]} />;
    const first = group[0];
    const min = Math.min(...group.map((l) => l.price));
    return (
      <Link
        key={first.id}
        href={`/group?f=${encodeURIComponent(first.franchiseName)}&t=${encodeURIComponent(first.title ?? "")}`}
        className="flex items-center gap-3 border-b border-chip py-3 last:border-b-0"
      >
        <Thumb
          src={group.find((l) => l.photos.length)?.photos[0]}
          type={first.goodsType}
          className="size-16 shrink-0 rounded"
        />
        <div className="flex min-w-0 grow flex-col gap-1">
          <span className="line-clamp-2 text-sm">{first.title}</span>
          <span className="text-[15px] font-bold">
            {won(min)}
            <span className="ml-1.5 text-xs font-normal text-sub">
              매물 {group.length}
            </span>
          </span>
        </div>
      </Link>
    );
  });
}
