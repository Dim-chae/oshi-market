import Link from "next/link";
import { Card } from "@/components/Card";
import { Thumb } from "@/components/Thumb";
import { TabBar } from "@/components/TabBar";
import { ListingRow } from "@/components/ListingRow";
import { getFranchises, getFreeListings, getRecentProducts } from "@/lib/data";
import { won } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [franchises, recent, free] = await Promise.all([
    getFranchises(),
    getRecentProducts(),
    getFreeListings({ limit: 5 }),
  ]);

  return (
    <>
      <div className="flex flex-col gap-3.5 bg-card px-4 pt-4 pb-5">
        <span className="font-display text-[26px] text-accent">오시마켓</span>
        <p className="rounded-xl bg-accent-soft px-3 py-2 text-xs text-accent">
          지금은 미리 보기 중이에요. 올라온 매물은 예시라 실제로 살 수 없어요
        </p>
        <Link href="/search" className="flex h-12 items-center rounded-2xl bg-bg px-4 text-sm text-sub">
          장르, 캐릭터, 상품 이름
        </Link>
      </div>

      <Card>
        <h2 className="mb-3 font-display text-[17px]">장르별로 보기</h2>
        <div className="flex flex-wrap gap-2">
          {franchises.map((f) => (
            <Link key={f.id} href={`/browse?f=${encodeURIComponent(f.name)}`} className="rounded-full bg-accent-soft px-3 py-2 text-[13px] font-bold text-accent">
              {f.name}
            </Link>
          ))}
          <span className="rounded-full bg-chip px-3 py-2 text-[13px] text-sub">곧 더 늘어나요</span>
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-[17px]">새로 올라온 매물</h2>
        <div className="grid grid-cols-3 gap-2.5">
          {recent.map(({ product, minPrice, photo }) => (
            <Link key={product.id} href={`/products/${product.id}`} className="flex flex-col gap-1.5">
              <Thumb src={photo} type={product.type} className="aspect-square w-full rounded-2xl" />
              <span className="line-clamp-2 text-[13px]">{product.name}</span>
              {minPrice !== null && <span className="text-[13px] font-bold">{won(minPrice)}~</span>}
            </Link>
          ))}
        </div>
        {free.length > 0 && (
          <div className="mt-3">
            {free.map(({ listing }) => (
              <ListingRow key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </Card>

      <TabBar current="/" />
    </>
  );
}
