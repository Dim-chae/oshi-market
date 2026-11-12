"use client";

import { selectCatalogItems, type CatalogItem } from "@/lib/item-catalog";
import { DiscoveryFilters } from "./DiscoveryFilters";
import { DiscoverySearch } from "./DiscoverySearch";
import { ResultsToolbar } from "./ResultsToolbar";
import { ItemGrid } from "./ItemCard";
import { useDiscoveryFilters } from "./useDiscoveryFilters";

export function CatalogExplorer({ items }: { items: CatalogItem[] }) {
  const [filters, update] = useDiscoveryFilters("catalog");
  const genres = [...new Set(items.map(item => item.franchise).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const characters = filters.f ? [...new Set(items.filter(item => item.franchise === filters.f).flatMap(item => item.characters))].sort((a, b) => a.localeCompare(b)) : [];
  const results = selectCatalogItems(items, { query: filters.q, franchise: filters.f, character: filters.c, type: filters.type || undefined, order: filters.sort });
  return <main className="grow bg-card px-4 pb-10 pt-5 md:px-0 md:pt-6">
    <h1 className="text-xl font-bold md:text-2xl">카탈로그</h1>
    <DiscoverySearch catalog query={filters.q} onSearch={q => update({ q })} />
    <DiscoveryFilters filters={filters} genres={genres} characters={characters} onChange={update} />
    <section aria-label="상품별 시세">
      <ResultsToolbar title="상품별 시세" count={results.length} catalog sort={filters.sort} onSort={sort => update({ sort })} />
      {results.length ? <ItemGrid items={results} showFranchise={!filters.f} /> : <div className="py-12 text-center">
        <p className="text-sm text-ink/60">조건에 맞는 상품 없음</p>
        {(filters.q || filters.c || filters.type) && <button onClick={() => update({ q: "", c: "", type: "" })} className="mt-3 min-h-11 text-sm underline">전체 상품 보기</button>}
      </div>}
    </section>
  </main>;
}
