import Link from "next/link";
import { Card } from "@/components/Card";
import { FreeListings } from "@/components/FreeListings";
import { ListingRow } from "@/components/ListingRow";
import { ProductRow } from "@/components/ProductRow";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import {
  getCharacters,
  getFreeListings,
  getProductsByCharacter,
  getSetListings,
} from "@/lib/data";

export const dynamic = "force-dynamic";

// 작품 → 캐릭터로 좁혀 보기. 검색어 없이 판매자가 적은 분류로 모은다
export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string; c?: string }>;
}) {
  const { f = "치이카와", c } = await searchParams;
  const [characters, products, free, sets] = await Promise.all([
    getCharacters(f),
    getProductsByCharacter(f, c),
    getFreeListings({ franchise: f, character: c }),
    getSetListings(f, c),
  ]);
  const chip = (active: boolean) =>
    `shrink-0 rounded px-3 py-1.5 text-[13px] ${active ? "bg-ink font-bold text-white" : "bg-chip"}`;
  const href = (character?: string) =>
    `/browse?f=${encodeURIComponent(f)}${character ? `&c=${encodeURIComponent(character)}` : ""}`;

  return (
    <>
      <TopBar title={f} backHref="/" />
      <div className="flex gap-1.5 overflow-x-auto bg-card px-4 py-3">
        <Link href={href()} className={chip(!c)}>
          전체
        </Link>
        {characters.map((ch) => (
          <Link
            key={ch.name}
            href={href(ch.name)}
            className={chip(ch.name === c)}
          >
            {ch.name} {ch.count}
          </Link>
        ))}
      </div>

      {products.length > 0 && (
        <Card>
          <p className="mb-1 text-xs text-sub">상품별 시세</p>
          {products.map((s) => (
            <ProductRow key={s.product.id} summary={s} />
          ))}
        </Card>
      )}

      {free.length > 0 && (
        <Card>
          <p className="mb-1 text-xs text-sub">그 밖의 매물</p>
          <FreeListings listings={free.map((x) => x.listing)} />
        </Card>
      )}

      {sets.length > 0 && (
        <Card>
          <p className="mb-1 text-xs text-sub">세트·일괄</p>
          {sets.map(({ listing }) => (
            <ListingRow key={listing.id} listing={listing} />
          ))}
        </Card>
      )}

      {products.length === 0 && free.length === 0 && sets.length === 0 && (
        <p className="py-16 text-center text-sm text-sub">매물 없음</p>
      )}

      <TabBar current="/search" />
    </>
  );
}
