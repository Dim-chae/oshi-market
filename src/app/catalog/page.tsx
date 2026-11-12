import Link from "next/link";
import Form from "next/form";
import { ItemGrid } from "@/components/ItemCard";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { getItemCatalog } from "@/lib/data";
import { parseBrowseFilters } from "@/lib/browse-results";
import { selectCatalogItems } from "@/lib/item-catalog";
import { GOODS_TYPE_LABEL, type GoodsType } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function CatalogPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; f?: string | string[]; c?: string | string[]; type?: string | string[]; sort?: string | string[] }>;
}) {
  const params = await searchParams;
  const f = typeof params.f === "string" && params.f.trim() ? params.f : "";
  const c = typeof params.c === "string" ? params.c : undefined;
  const { type, sort } = parseBrowseFilters(params);
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const catalog = (await getItemCatalog()).filter(item => item.productId);
  const characters = [...new Set(catalog.filter(item => !f || item.franchise === f).flatMap(item => item.characters))].sort().map(name => ({ name, count: catalog.filter(item => (!f || item.franchise === f) && item.characters.includes(name)).length }));
  const genres = [...new Set(catalog.map(item => item.franchise).filter(Boolean))].sort();
  const results = selectCatalogItems(catalog, { query: q, franchise: f, character: c, type, order: sort });
  const products = results;
  const href = (character = c, goods: GoodsType | "" = type ?? "", order = sort) => {
    const next = new URLSearchParams({ ...(f ? { f } : {}), ...(q ? { q } : {}) });
    if (character) next.set("c", character);
    if (goods) next.set("type", goods);
    if (order !== "offers") next.set("sort", order);
    return `/catalog?${next}`;
  };
  const characterClass = (active: boolean) => `flex min-h-11 shrink-0 items-center rounded border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 ${active ? "border-ink font-bold" : "border-line text-ink/70 hover:border-ink"}`;
  const empty = !products.length;

  return <>
    <TopBar title="카탈로그 베타" backHref="/" />
    <div className="bg-card px-4 pb-5 pt-6 md:px-0 md:pb-8 md:pt-10">
      <h2 className="break-words text-3xl font-bold md:text-4xl">{f || "전체 상품"}</h2>
      <Form action="/catalog" role="search" aria-label="카탈로그 검색" className="mt-5 flex gap-2">
        {f && <input type="hidden" name="f" value={f} />}{c && <input type="hidden" name="c" value={c} />}{type && <input type="hidden" name="type" value={type} />}<input type="hidden" name="sort" value={sort} />
        <input type="search" name="q" defaultValue={q} aria-label="카탈로그 상품 검색" placeholder="상품명·상품코드 검색" maxLength={200} className="min-h-11 min-w-0 flex-1 rounded border border-line bg-bg px-3 text-base" />
        <button className="min-h-11 rounded bg-accent px-4 text-sm text-white">검색</button>
      </Form>
      <nav aria-label="장르" className="mt-4 flex gap-2 overflow-x-auto py-1">
        {[["", "전체 장르"], ...genres.map(genre => [genre, genre])].map(([value, label]) => <Link key={value} href={`/catalog?${new URLSearchParams({ ...(value ? { f: value } : {}), ...(q ? { q } : {}) })}`} aria-current={f === value ? "page" : undefined} className={characterClass(f === value)}>{label}</Link>)}
      </nav>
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
      <Form action="/catalog" className="flex flex-wrap items-center justify-end gap-3 py-4">
        <input type="hidden" name="q" value={q} /><input type="hidden" name="f" value={f} />{c && <input type="hidden" name="c" value={c} />}{type && <input type="hidden" name="type" value={type} />}
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="browse-sort">상품 정렬</label>
          <select key={sort} id="browse-sort" name="sort" defaultValue={sort} className="min-h-11 max-w-full rounded border border-line bg-card px-2 text-sm focus-visible:outline-2">
            <option value="offers">매물 많은순</option><option value="price-asc">낮은 가격순</option><option value="price-desc">높은 가격순</option>
          </select>
          <button className="min-h-11 rounded border border-ink px-3 text-sm hover:bg-chip focus-visible:outline-2">정렬 적용</button>
        </div>
      </Form>
    </div>
    {products.length > 0 && <section aria-label="상품별 시세" className="bg-card px-4 pb-10 pt-2 md:px-0">
      <h2 className="mb-5 text-lg font-bold">상품별 시세 <span className="ml-1 text-sm font-normal text-ink/70">{products.length}</span></h2>
      <ItemGrid items={products} showFranchise={!f} />
    </section>}
    {empty && <div className="bg-card px-4 py-16 text-center">
      <p className="text-sm text-ink/70">{"조건에 맞는 상품 없음"}</p>
      {(type || c || q) && <Link href={`/catalog?${new URLSearchParams(f ? { f } : {})}`} className="mt-4 inline-flex min-h-11 items-center text-sm underline">전체 상품 보기</Link>}
    </div>}
    <TabBar current="/search" />
  </>;
}
