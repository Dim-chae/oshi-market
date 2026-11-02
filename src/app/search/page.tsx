import { TabBar } from "@/components/TabBar";
import Link from "next/link";
import { ListingCard } from "@/components/ListingCard";
import { redirect } from "next/navigation";
import { RecentSearches, SearchForm } from "@/components/RecentSearches";
import { getFeed, resolveName } from "@/lib/data";
import { orderSearchResults, parseSearchOrder, SEARCH_ORDERS, type SearchOrder } from "@/lib/search-order";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; sort?: string | string[] }>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const order = parseSearchOrder(params.sort);
  const named = await resolveName(q);
  if (named) {
    const c = named.character
      ? `&c=${encodeURIComponent(named.character)}`
      : "";
    redirect(`/browse?f=${encodeURIComponent(named.franchise)}${c}`);
  }
  const query = q.trim();
  const candidates = await getFeed({ query, limit: query ? 300 : 20 });
  const items = orderSearchResults(candidates, order, query ? 120 : 20);
  const sortHref = (value: SearchOrder) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (value !== "newest") next.set("sort", value);
    return `/search${next.size ? `?${next}` : ""}`;
  };

  return (
    <>
      <SearchForm key={order} q={q} />

      {!query && <RecentSearches />}
      <section className="bg-card px-4 pt-3 pb-8 md:px-0">
        <h2 className="text-base font-bold">
          {query ? (
            <>
              매물 <span className="font-normal text-sub">{items.length}</span>
            </>
          ) : (
            "최근 등록"
          )}
        </h2>
        <nav aria-label="매물 정렬" className="mt-3 flex w-full max-w-sm gap-1 rounded bg-chip p-1">
          {SEARCH_ORDERS.map(({ value, label }) => <Link key={value} href={sortHref(value)} scroll={false}
            aria-current={order === value ? "true" : undefined}
            className={`flex min-h-11 min-w-0 flex-1 items-center justify-center rounded px-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 ${order === value ? "bg-card font-bold" : "hover:bg-card/60"}`}>
            {label}
          </Link>)}
        </nav>
        <p className="mt-2 mb-4 text-sm text-ink/70">
          {query ? "최근 매물 300건에서 검색 · 최대 120건 표시" : "최근 등록 20건 내 정렬"}
          <span className="block">가격은 배송비 제외</span>
        </p>
        {items.length === 0 ? (
          <p className="py-12 text-center text-sm text-sub">검색 결과 없음</p>
        ) : (
          <div className="grid grid-cols-3 gap-x-2.5 gap-y-5 md:grid-cols-5 md:gap-x-4">
            {items.map((item) => (
              <ListingCard key={item.listing.id} item={item} />
            ))}
          </div>
        )}
      </section>

      <TabBar current="/search" />
    </>
  );
}
