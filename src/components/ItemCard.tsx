import Link from "next/link";
import { Thumb } from "./Thumb";
import { GOODS_TYPE_LABEL } from "@/lib/types";
import { won } from "@/lib/format";
import type { CatalogItem } from "@/lib/item-catalog";

export function ItemCard({ item }: { item: CatalogItem }) {
  const identity = [item.character, GOODS_TYPE_LABEL[item.type], item.variant]
    .filter((value): value is string => Boolean(value && !item.name.includes(value)));
  return <Link href={item.href} data-catalog-key={item.key} className="group min-w-0 rounded focus-visible:outline-2 focus-visible:outline-offset-4">
    <Thumb src={item.photo} type={item.type} alt={item.name} fit="contain" className="aspect-square w-full rounded" />
    <div className="mt-3 space-y-1">
      <p className="truncate text-xs text-ink/70">{item.franchise}</p>
      <h3 className="line-clamp-2 min-h-10 break-words text-sm leading-5 group-hover:underline">{item.name}</h3>
      {identity.length > 0 && <p className="line-clamp-2 text-xs leading-5 text-ink/70">{identity.join(" · ")}</p>}
      <p className="text-base font-bold tabular-nums">{item.minPrice === null ? "판매 매물 없음" : `${won(item.minPrice)}~`}</p>
      <p className="text-xs text-ink/70">매물 {item.offerCount}{item.sellerIds.length > 0 && ` · 판매자 ${item.sellerIds.length}`}</p>
    </div>
  </Link>;
}

export function ItemGrid({ items }: { items: CatalogItem[] }) {
  return <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-5">{items.map(item => <ItemCard key={item.key} item={item} />)}</div>;
}
