import { Card } from "@/components/Card";
import { ProductRow } from "@/components/ProductRow";
import { TabBar } from "@/components/TabBar";
import { searchProducts } from "@/lib/data";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const results = await searchProducts(q);

  return (
    <>
      <form action="/search" className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-line bg-card px-4">
        <input
          name="q"
          defaultValue={q}
          placeholder="작품, 캐릭터, 상품 이름"
          className="h-10 grow rounded-xl bg-bg px-3 text-sm outline-none"
        />
        <button className="h-10 rounded-xl bg-ink px-4 text-sm font-bold text-white">검색</button>
      </form>

      <Card>
        <p className="mb-1 text-xs text-sub">매물 있는 것만 · 매물 많은 순</p>
        {results.length === 0 ? (
          <p className="py-8 text-center text-sm text-sub">아직 매물이 없어요</p>
        ) : (
          results.map((s) => <ProductRow key={s.product.id} summary={s} />)
        )}
      </Card>

      <TabBar current="/search" />
    </>
  );
}
