import Link from "next/link";
import { Thumb } from "./Thumb";
import type { ProductSummary } from "@/lib/types";
import { won } from "@/lib/format";

export function ProductRow({ summary }: { summary: ProductSummary }) {
  const { product, listingCount, minPrice } = summary;
  return (
    <Link
      href={`/products/${product.id}`}
      className="flex items-center gap-3 border-b border-chip py-3 last:border-b-0"
    >
      <Thumb
        src={product.photo}
        fit="contain"
        type={product.type}
        className="size-16 shrink-0 rounded"
      />
      <div className="flex min-w-0 grow flex-col gap-1">
        <span className="line-clamp-2 text-sm">{product.name}</span>
        <span className="text-[15px] font-bold">
          {minPrice === null ? "판매 매물 없음" : won(minPrice)}
          <span className="ml-1.5 text-xs font-normal text-sub">
            매물 {listingCount}
          </span>
        </span>
      </div>
    </Link>
  );
}
