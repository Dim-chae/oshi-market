import type { DiscoveryFilters } from "@/lib/discovery";

export function ResultsToolbar({ title, count, catalog = false, sort, onSort }: {
  title: string; count: number; catalog?: boolean; sort: DiscoveryFilters["sort"]; onSort: (sort: DiscoveryFilters["sort"]) => void;
}) {
  return <div data-testid="results-toolbar" className="mb-4 mt-5 flex min-h-10 items-center justify-between gap-3">
    <h2 className="text-base font-bold md:text-lg">{title} <span className="ml-1 text-sm font-normal text-ink/60">{count}</span></h2>
    <div className="shrink-0">
      <label className="sr-only" htmlFor="discovery-sort">{catalog ? "상품 정렬" : "매물 정렬"}</label>
      <select id="discovery-sort" value={sort} onChange={event => onSort(event.target.value as DiscoveryFilters["sort"])} className="h-10 rounded border border-line bg-card px-2 text-sm focus-visible:outline-2">
        <option value={catalog ? "offers" : "newest"}>{catalog ? "매물 많은순" : "최신순"}</option>
        <option value="price-asc">낮은 가격순</option><option value="price-desc">높은 가격순</option>
      </select>
    </div>
  </div>;
}
