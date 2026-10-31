import Link from "next/link";
import { Thumb } from "./Thumb";
import type { ProductSummary } from "@/lib/types";
import { won } from "@/lib/format";

export function ProductRow({ summary }: { summary: ProductSummary }) {
  const { product, listingCount, minPrice, photo } = summary;
  return (
    <Link href={`/products/${product.id}`} className="flex items-center gap-3 border-b border-chip py-3 last:border-b-0">
      <Thumb src={photo} type={product.type} className="size-16 shrink-0 rounded-xl" />
      <div className="flex grow flex-col gap-0.5">
        <span className="text-sm">{product.name}</span>
        <span className="text-xs text-sub">매물 {listingCount}</span>
      </div>
      <span className="text-[15px] font-bold">{minPrice === null ? "-" : `${won(minPrice)}~`}</span>
    </Link>
  );
}
