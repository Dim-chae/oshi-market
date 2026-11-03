import type { RecentTrade } from "@/lib/item-catalog";
import { won } from "@/lib/format";

export function CatalogPrice({ minPrice, recentTrade }: { minPrice: number | null; recentTrade?: RecentTrade }) {
  const history = minPrice === null ? recentTrade : undefined;
  return <>
    <p className="text-base font-bold leading-6 tabular-nums">
      {minPrice !== null ? `${won(minPrice)}~` : history ? `최근 거래 ${won(history.price)}` : "판매 매물 없음"}
    </p>
    {history && <time dateTime={history.completedAt} className="block text-xs leading-4 text-ink/70">
      {new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(history.completedAt))}
    </time>}
  </>;
}
