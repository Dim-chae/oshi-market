import Link from "next/link";
import { Thumb } from "./Thumb";
import { won } from "@/lib/format";
import type { CatalogItem } from "@/lib/item-catalog";

export function ItemCard({ item, showFranchise = false }: { item: CatalogItem; showFranchise?: boolean }) {
  return <Link href={item.href} data-catalog-key={item.key} className="group flex min-w-0 flex-col rounded focus-visible:outline-2 focus-visible:outline-offset-4">
    <Thumb src={item.photo} type={item.type} alt={item.name} fit="contain" className="aspect-square w-full shrink-0 rounded" />
    <div className="mt-2 min-w-0 space-y-1">
      {showFranchise && <p data-item-franchise className="truncate text-xs leading-4 text-ink/70">{item.franchise || "\u00a0"}</p>}
      <h3 title={item.name} className="truncate text-sm leading-5 group-hover:underline">{item.name}</h3>
      <p className="text-base font-bold leading-6 tabular-nums">{item.minPrice === null ? "판매 매물 없음" : `${won(item.minPrice)}~`}</p>
    </div>
  </Link>;
}

export function ItemGrid({ items, showFranchise = false }: { items: CatalogItem[]; showFranchise?: boolean }) {
  return <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-5">{items.map(item => <ItemCard key={item.key} item={item} showFranchise={showFranchise} />)}</div>;
}
