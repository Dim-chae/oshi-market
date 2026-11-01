import { Card } from "@/components/Card";
import { ProductRow } from "@/components/ProductRow";
import { TabBar } from "@/components/TabBar";
import { FreeListings } from "@/components/FreeListings";
import { redirect } from "next/navigation";
import { RecentSearches, SearchForm } from "@/components/RecentSearches";
import { getFreeListings, resolveName, searchProducts } from "@/lib/data";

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
  const [results, free] = query
    ? await Promise.all([searchProducts(q), getFreeListings({ query: q })])
    : [[], []];

  return (
    <>
      <SearchForm q={q} />

      {!query ? (
        <RecentSearches />
      ) : results.length + free.length === 0 ? (
        <Card>
          <p className="py-8 text-center text-sm text-sub">검색 결과 없음</p>
        </Card>
      ) : (
        results.length > 0 && (
          <Card>
            {results.map((s) => (
              <ProductRow key={s.product.id} summary={s} />
            ))}
          </Card>
        )
      )}

      {free.length > 0 && (
        <Card>
          <FreeListings listings={free.map((x) => x.listing)} />
        </Card>
      )}

      <TabBar current="/search" />
    </>
  );
}
