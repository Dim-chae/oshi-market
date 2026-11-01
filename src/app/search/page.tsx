import { TabBar } from "@/components/TabBar";
import { ListingCard } from "@/components/ListingCard";
import { redirect } from "next/navigation";
import { RecentSearches, SearchForm } from "@/components/RecentSearches";
import { getFeed, resolveName } from "@/lib/data";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const named = await resolveName(q);
  if (named) {
    const c = named.character
      ? `&c=${encodeURIComponent(named.character)}`
      : "";
    redirect(`/browse?f=${encodeURIComponent(named.franchise)}${c}`);
  }
  const query = q.trim();
  const items = await getFeed({ query, limit: query ? 120 : 20 });

  return (
    <>
      <SearchForm q={q} />

      {!query && <RecentSearches />}
      <section className="bg-card px-4 pt-3 pb-8 md:px-0">
        <h2 className="mb-3 text-base font-bold">
          {query ? (
            <>
              매물 <span className="font-normal text-sub">{items.length}</span>
            </>
          ) : (
            "최근 등록"
          )}
        </h2>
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
