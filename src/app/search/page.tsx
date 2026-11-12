import Link from "next/link";
import { redirect } from "next/navigation";
import { TabBar } from "@/components/TabBar";
import { ListingGrid } from "@/components/ListingCard";
import { CatalogBetaLink } from "@/components/CatalogBetaLink";
import { RecentSearches, SearchForm } from "@/components/RecentSearches";
import { getFranchises, getMarketplaceListings, resolveName } from "@/lib/data";
import { selectMarketplaceListings } from "@/lib/marketplace";
import { parseSearchOrder, SEARCH_ORDERS, type SearchOrder } from "@/lib/search-order";

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; sort?: string | string[] }>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const order = parseSearchOrder(params.sort);
  const named = await resolveName(q);
  if (named) redirect(`/browse?f=${encodeURIComponent(named.franchise)}${named.character ? `&c=${encodeURIComponent(named.character)}` : ""}`);
  const query = q.trim();
  if (!query) {
    const franchises = await getFranchises();
    return <>
      <SearchForm q="" />
      <RecentSearches />
      <section aria-label="장르" className="bg-card px-4 pt-5 pb-8 md:px-0">
        <div className="mb-3 flex items-center justify-between gap-3"><h1 className="text-lg font-bold">장르</h1><CatalogBetaLink /></div>
        <nav aria-label="장르 탐색" className="grid grid-cols-2 gap-x-6 md:grid-cols-4">
          {franchises.map(franchise => <Link key={franchise.id} href={`/browse?f=${encodeURIComponent(franchise.name)}`}
            className="flex min-h-14 min-w-0 items-center border-b border-line py-3 text-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">{franchise.name}</Link>)}
        </nav>
      </section>
      <TabBar current="/search" />
    </>;
  }
  const matches = selectMarketplaceListings(await getMarketplaceListings(), { query, order });
  const items = matches.filter(i => !i.listing.isSet);
  const sets = matches.filter(i => i.listing.isSet);
  const sortHref = (value: SearchOrder) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (value !== "newest") next.set("sort", value);
    return `/search${next.size ? `?${next}` : ""}`;
  };
  return <>
    <SearchForm key={order} q={q} />
    <section aria-label="매물" className="bg-card px-4 pt-3 pb-8 md:px-0">
      <div className="flex items-center justify-between gap-3"><h1 className="text-lg font-bold">매물 <span className="text-sm font-normal text-ink/70">{matches.length}</span></h1><CatalogBetaLink href={`/catalog?${new URLSearchParams({ q: query })}`} /></div>
      <nav aria-label="매물 정렬" className="mb-5 mt-3 flex w-full max-w-sm gap-1 rounded bg-chip p-1">
        {SEARCH_ORDERS.map(({ value, label }) => <Link key={value} href={sortHref(value)} scroll={false} aria-current={order === value ? "true" : undefined}
          className={`flex min-h-11 min-w-0 flex-1 items-center justify-center rounded px-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 ${order === value ? "bg-card font-bold" : "hover:bg-card/60"}`}>{label}</Link>)}
      </nav>
      {items.length ? <ListingGrid items={items} showFranchise /> : sets.length === 0 ? <p className="py-12 text-center text-sm text-sub">검색 결과 없음</p> : null}
    </section>
    {sets.length > 0 && <section aria-label="세트·일괄" className="bg-card px-4 py-6 md:border-t md:border-line md:px-0"><h2 className="mb-5 text-lg font-bold">세트·일괄</h2><ListingGrid items={sets} showFranchise /></section>}
    <TabBar current="/search" />
  </>;
}
