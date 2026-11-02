import Link from "next/link";
import { Thumb } from "./Thumb";
import { won } from "@/lib/format";
import { GOODS_TYPE_LABEL, type ProductSummary } from "@/lib/types";

export function CatalogCard({ summary }: { summary: ProductSummary }) {
  const { product, minPrice, listingCount } = summary;
  return <Link href={`/products/${product.id}`} className="group min-w-0 rounded focus-visible:outline-2 focus-visible:outline-offset-4">
    <div className="aspect-square overflow-hidden rounded bg-card">
      <Thumb src={product.photo} type={product.type} alt={product.name} fit="contain" className="size-full" />
    </div>
    <div className="mt-3 space-y-1">
      <p className="text-xs text-ink/70">{[product.character, GOODS_TYPE_LABEL[product.type]].filter(Boolean).join(" · ")}</p>
      <h3 className="line-clamp-2 min-h-10 break-words text-sm leading-5 group-hover:underline">{product.name}</h3>
      <p className="text-base font-bold tabular-nums">{minPrice === null ? "판매 매물 없음" : won(minPrice)}</p>
      <p className="text-xs text-ink/70">{minPrice !== null && "판매 최저가 · "}매물 {listingCount}</p>
    </div>
  </Link>;
}
