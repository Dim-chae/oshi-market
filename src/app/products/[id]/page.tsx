import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/Card";
import { GradeChips } from "@/components/GradeChips";
import { Thumb } from "@/components/Thumb";
import { TopBar } from "@/components/TopBar";
import { getProduct, getProductListings } from "@/lib/data";
import { won } from "@/lib/format";
import { GOODS_TYPE_LABEL } from "@/lib/types";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [product, listings] = await Promise.all([getProduct(id), getProductListings(id)]);
  if (!product) notFound();

  return (
    <>
      <TopBar title="상품" backHref="/search" />
      <div className="flex items-center gap-4 bg-card px-4 py-5">
        <Thumb src={listings.find((x) => x.listing.photos.length)?.listing.photos[0]} type={product.type} className="size-24 shrink-0 rounded-[18px]" />
        <div className="flex flex-col gap-1">
          <span className="text-xs text-sub">
            {[product.character, GOODS_TYPE_LABEL[product.type]].filter(Boolean).join(" · ")}
          </span>
          <span className="font-display text-xl">{product.name}</span>
        </div>
      </div>

      <Card>
        <div className="mb-3 flex items-baseline gap-2">
          <h2 className="font-display text-[17px]">매물 {listings.length}</h2>
          <span className="text-xs text-sub">싼 순</span>
        </div>
        {listings.length === 0 && <p className="py-6 text-center text-sm text-sub">지금은 매물이 없어요</p>}
        <div className="flex flex-col gap-2">
          {listings.map(({ listing: l, seller }) => (
            <Link key={l.id} href={`/listings/${l.id}`} className="flex items-center gap-2.5 rounded-2xl border border-line p-3">
              <Thumb src={l.photos[0]} type={product.type} className="size-12 shrink-0 rounded-xl" />
              <div className="flex grow flex-col gap-1">
                <GradeChips bodyGrade={l.bodyGrade} boxGrade={l.boxGrade} sealed={l.sealed} />
                <span className="text-[13px] text-sub">{seller.nickname}</span>
              </div>
              <span className="text-[15px] font-bold">{won(l.price)}</span>
            </Link>
          ))}
        </div>
      </Card>
    </>
  );
}
