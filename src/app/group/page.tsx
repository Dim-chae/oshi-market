import { VerifiedBadge } from "@/components/VerifiedBadge";
import Link from "next/link";
import { Card } from "@/components/Card";
import { GradeChips } from "@/components/GradeChips";
import { Thumb } from "@/components/Thumb";
import { TopBar } from "@/components/TopBar";
import { getListingsByTitle } from "@/lib/data";
import { won } from "@/lib/format";

export const dynamic = "force-dynamic";

// 카탈로그에 없지만 같은 이름으로 올라온 매물들, 싼 순
export default async function GroupPage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string; t?: string }>;
}) {
  const { f = "", t = "" } = await searchParams;
  const lines = await getListingsByTitle(f, t);

  return (
    <>
      <TopBar title="상품" backHref={`/browse?f=${encodeURIComponent(f)}`} />
      <div className="flex items-center gap-4 bg-card px-4 py-5">
        <Thumb
          src={lines.find((x) => x.listing.photos.length)?.listing.photos[0]}
          type={lines[0]?.listing.goodsType}
          className="size-24 shrink-0 rounded"
        />
        <div className="flex flex-col gap-1">
          <span className="text-xs text-sub">{f}</span>
          <span className="font-bold text-lg">{t}</span>
        </div>
      </div>
      <Card>
        <div className="mb-3 flex items-baseline gap-2">
          <h2 className="font-bold text-[15px]">매물 {lines.length}</h2>
          <span className="text-xs text-sub">싼 순</span>
        </div>
        <div className="flex flex-col gap-2">
          {lines.map(({ listing: l, seller }) => (
            <Link
              key={l.id}
              href={`/listings/${l.id}`}
              className="flex items-center gap-2.5 rounded border border-line p-3"
            >
              <Thumb
                src={l.photos[0]}
                type={l.goodsType}
                className="size-12 shrink-0 rounded"
              />
              <div className="flex grow flex-col gap-1">
                <GradeChips listing={l} />
                <span className="text-[13px] text-sub">{seller.nickname}<VerifiedBadge verified={seller.verified} /></span>
              </div>
              <span className="text-[15px] font-bold">{won(l.price)}</span>
            </Link>
          ))}
        </div>
      </Card>
    </>
  );
}
