"use client";

import type { FeedItem } from "@/lib/data";
import type { Franchise } from "@/lib/types";
import { listingGenres, marketplaceCharacters, selectMarketplaceListings } from "@/lib/marketplace";
import { DiscoveryFilters } from "./DiscoveryFilters";
import { DiscoverySearch } from "./DiscoverySearch";
import { ListingGrid } from "./ListingCard";
import { ResultsToolbar } from "./ResultsToolbar";
import { useDiscoveryFilters } from "./useDiscoveryFilters";

export function ListingExplorer({ items, franchises }: { items: FeedItem[]; franchises: Franchise[] }) {
  const [filters, update] = useDiscoveryFilters("listings");
  const genres = [...new Set([...franchises.map(f => f.name), ...items.flatMap(item => listingGenres(item.listing))])].filter(Boolean).sort((a, b) => a.localeCompare(b));
  const characters = filters.f ? marketplaceCharacters(items, filters.f).map(character => character.name) : [];
  const results = selectMarketplaceListings(items, { query: filters.q, franchise: filters.f, character: filters.c, type: filters.type || undefined, order: filters.sort === "offers" ? "newest" : filters.sort });
  const singles = results.filter(item => !item.listing.isSet), sets = results.filter(item => item.listing.isSet);
  return <main className="grow bg-card px-4 pb-10 pt-5 md:px-0 md:pt-6">
    <h1 className="text-xl font-bold md:text-2xl">{filters.f || "전체 매물"}</h1>
    <DiscoverySearch query={filters.q} onSearch={q => update({ q })} />
    <DiscoveryFilters filters={filters} genres={genres} characters={characters} onChange={update} />
    <section aria-label="판매 중 매물">
      <ResultsToolbar title="판매 중 매물" count={results.length} sort={filters.sort} onSort={sort => update({ sort })} />
      {singles.length > 0 && <ListingGrid items={singles} showFranchise={!filters.f} />}
      {!results.length && <div className="py-12 text-center">
        <p className="text-sm text-ink/60">조건에 맞는 매물 없음</p>
        {(filters.q || filters.c || filters.type) && <button onClick={() => update({ q: "", c: "", type: "" })} className="mt-3 min-h-11 text-sm underline">전체 매물 보기</button>}
      </div>}
    </section>
    {sets.length > 0 && <section aria-label="세트·일괄" className="mt-8 border-t border-line pt-5">
      <h2 className="mb-4 text-lg font-bold">세트·일괄 <span className="text-sm font-normal text-ink/60">{sets.length}</span></h2>
      <ListingGrid items={sets} showFranchise={!filters.f} />
    </section>}
  </main>;
}
