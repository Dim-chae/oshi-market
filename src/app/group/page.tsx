import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductOffers } from "@/components/ProductOffers";
import { TopBar } from "@/components/TopBar";
import { getListingsByTitle } from "@/lib/data";
import { groupHref } from "@/lib/item-catalog";
import { parseBrowseFilters } from "@/lib/browse-results";
import { won } from "@/lib/format";
import { GOODS_TYPE_LABEL } from "@/lib/types";
import { MetaLine } from "@/components/MetaLine";

export const dynamic = "force-dynamic";

export default async function GroupPage({ searchParams }: {
  searchParams: Promise<{ f?: string | string[]; t?: string | string[]; c?: string | string[]; type?: string | string[] }>;
}) {
  const params = await searchParams;
  const f = typeof params.f === "string" ? params.f : "";
  const t = typeof params.t === "string" ? params.t : "";
  const c = typeof params.c === "string" ? params.c : "";
  const { type } = params;
  if (!f || !t) notFound();
  const parsed = parseBrowseFilters({ type }).type;
  const lines = await getListingsByTitle(f, t, parsed ? { character: c, type: parsed } : undefined);
  const variants = new Map(lines.map(({listing}) => [groupHref(listing), listing]));
  // 이전 f/t 주소는 서로 다른 캐릭터·종류를 섞지 않고 품목을 먼저 선택한다.
  const ambiguous = !parsed && variants.size > 1;
  return <>
    <TopBar title="상품" backHref={`/browse?f=${encodeURIComponent(f)}`} />
    <div className="bg-card px-4 py-6 md:px-0 md:py-10">
      <MetaLine className="text-sm text-sub" items={[f, c, parsed ? GOODS_TYPE_LABEL[parsed] : ""]} />
      <h1 className="mt-2 break-words text-2xl font-bold">{t}</h1>
      {!ambiguous && <>
        <p className="mt-6 text-3xl font-bold tabular-nums">{lines.length ? `${won(lines[0].listing.price)}~` : "판매 중인 매물 없음"}</p>
      </>}
    </div>
    {ambiguous ? <section aria-label="품목 선택" className="bg-card px-4 py-6 md:px-0"><h2 className="text-lg font-bold">품목 선택</h2>
      <div className="mt-4 divide-y divide-line">{[...variants.entries()].map(([href, listing]) => <Link key={href} href={href} className="flex min-h-14 items-center gap-3 text-sm underline">{[listing.character, GOODS_TYPE_LABEL[listing.goodsType]].filter(Boolean).join(" ")}</Link>)}</div>
    </section> : <ProductOffers offers={lines} />}
  </>;
}
