import Link from "next/link";
import { ListingRow } from "@/components/ListingRow";
import { CatalogCard } from "@/components/CatalogCard";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { getCharacters, getBrowseCatalog, getSetListings } from "@/lib/data";
import { browseResults, parseBrowseFilters } from "@/lib/browse-results";
import { GOODS_TYPE_LABEL, type GoodsType } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BrowsePage({ searchParams }: {
  searchParams: Promise<{ f?: string | string[]; c?: string | string[]; type?: string | string[]; sort?: string | string[] }>;
}) {
  const params = await searchParams;
  const f = typeof params.f === "string" && params.f.trim() ? params.f : "치이카와";
  const c = typeof params.c === "string" ? params.c : undefined;
  const { type, sort } = parseBrowseFilters(params);
  const [characters, catalog, setItems] = await Promise.all([
    getCharacters(f), getBrowseCatalog(f, c), getSetListings(f, c),
  ]);
  const { products, listings, sets } = browseResults(catalog, setItems.map(s => s.listing), type, sort);
  const href = (character = c, goods: GoodsType | "" = type ?? "", order = sort) => {
    const next = new URLSearchParams({ f });
    if (character) next.set("c", character);
    if (goods) next.set("type", goods);
    if (order !== "offers") next.set("sort", order);
    return `/browse?${next}`;
  };
  const characterClass = (active: boolean) => `flex min-h-11 shrink-0 items-center rounded border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 ${active ? "border-ink font-bold" : "border-line text-ink/70 hover:border-ink"}`;
  const empty = !products.length && !listings.length && !sets.length;

  return <>
    <TopBar title="상품 둘러보기" backHref="/" />
    <div className="bg-card px-4 pb-5 pt-6 md:px-0 md:pb-8 md:pt-10">
      <h2 className="break-words text-3xl font-bold md:text-4xl">{f}</h2>
      <p className="mt-3 text-sm text-ink/70">상품 {catalog.products.length} · 개별 매물 {catalog.listings.length} · 세트 {setItems.length}</p>
      <nav aria-label="캐릭터" className="mt-6 flex gap-2 overflow-x-auto py-1">
        <Link href={href("")} aria-current={!c ? "page" : undefined} className={characterClass(!c)}>전체 캐릭터</Link>
        {characters.map(ch => <Link key={ch.name} href={href(ch.name)} aria-current={ch.name === c ? "page" : undefined} className={characterClass(ch.name === c)}>{ch.name}<span className="ml-2 text-xs text-ink/70">{ch.count}</span></Link>)}
      </nav>
    </div>
    <div className="bg-card px-4 md:px-0">
      <nav aria-label="굿즈 종류" className="flex gap-5 overflow-x-auto border-b border-line">
        {[["", "전체"], ...Object.entries(GOODS_TYPE_LABEL)].map(([value, label]) => <Link key={value} href={href(c, value as GoodsType | "")} aria-current={(type ?? "") === value ? "page" : undefined}
          className={`flex min-h-12 shrink-0 items-center border-b-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] ${(type ?? "") === value ? "border-ink font-bold" : "border-transparent text-ink/70 hover:text-ink"}`}>{label}</Link>)}
      </nav>
      <form action="/browse" className="flex flex-wrap items-center justify-between gap-3 py-4">
        <input type="hidden" name="f" value={f} />{c && <input type="hidden" name="c" value={c} />}{type && <input type="hidden" name="type" value={type} />}
        <p className="text-sm text-ink/70">{c || "전체 캐릭터"} · {type ? GOODS_TYPE_LABEL[type] : "전체 종류"}</p>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="browse-sort">상품 정렬</label>
          <select key={sort} id="browse-sort" name="sort" defaultValue={sort} className="min-h-11 max-w-full rounded border border-line bg-card px-2 text-sm focus-visible:outline-2">
            <option value="offers">매물 많은순</option><option value="price-asc">낮은 가격순</option><option value="price-desc">높은 가격순</option>
          </select>
          <button className="min-h-11 rounded border border-ink px-3 text-sm hover:bg-chip focus-visible:outline-2">정렬 적용</button>
        </div>
      </form>
    </div>
    {products.length > 0 && <section aria-label="상품별 시세" className="bg-card px-4 pb-10 pt-2 md:px-0">
      <h2 className="mb-5 text-lg font-bold">상품별 시세 <span className="ml-1 text-sm font-normal text-ink/70">{products.length}</span></h2>
      <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-4 md:gap-x-5">{products.map(summary => <CatalogCard key={summary.product.id} summary={summary} />)}</div>
    </section>}
    {listings.length > 0 && <section aria-label="개별 매물" className="mt-2 bg-card px-4 py-6 md:mt-0 md:border-t md:border-line md:px-0">
      <h2 className="mb-3 text-lg font-bold">개별 매물 <span className="ml-1 text-sm font-normal text-ink/70">{listings.length}</span></h2>
      <div className="grid gap-x-8 md:grid-cols-2">{listings.map(listing => <ListingRow key={listing.id} listing={listing} />)}</div>
    </section>}
    {sets.length > 0 && <section aria-label="세트·일괄" className="mt-2 bg-card px-4 py-6 md:mt-0 md:border-t md:border-line md:px-0">
      <h2 className="mb-3 text-lg font-bold">세트·일괄 <span className="ml-1 text-sm font-normal text-ink/70">{sets.length}</span></h2>
      {sets.map(listing => <ListingRow key={listing.id} listing={listing} />)}
    </section>}
    {empty && <div className="bg-card px-4 py-16 text-center">
      <p className="text-sm text-ink/70">{type ? "조건에 맞는 상품·매물 없음" : "매물 없음"}</p>
      {(type || c) && <Link href={href("", "")} className="mt-4 inline-flex min-h-11 items-center text-sm underline">전체 상품 보기</Link>}
    </div>}
    <TabBar current="/search" />
  </>;
}
