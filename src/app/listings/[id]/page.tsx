import { notFound } from "next/navigation";
import { Card } from "@/components/Card";
import { GradeChips } from "@/components/GradeChips";
import { TopBar } from "@/components/TopBar";
import { ListingActions } from "./ListingActions";
import { getListingDetail } from "@/lib/data";
import { listingName, won } from "@/lib/format";

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getListingDetail(id);
  if (!detail) notFound();
  const { listing, product, seller } = detail;

  return (
    <>
      <TopBar title="매물 상세" backHref={product ? `/products/${product.id}` : "/search"} />
      <div className="flex aspect-square items-center justify-center bg-line text-sm text-sub">판매자 사진</div>

      <div className="flex flex-col gap-2.5 bg-card px-4 py-5">
        <span className="text-[13px] text-sub">
          {[listing.franchiseName, listing.character].filter(Boolean).join(" · ")}
        </span>
        <span className="font-display text-xl">{listingName(listing, product)}</span>
        <span className="text-[22px] font-bold">{won(listing.price)}</span>
        <GradeChips bodyGrade={listing.bodyGrade} boxGrade={listing.boxGrade} sealed={listing.sealed} />
      </div>

      {listing.memo && (
        <Card>
          <h2 className="mb-2 font-display text-base">판매자 메모</h2>
          <p className="text-sm">{listing.memo}</p>
        </Card>
      )}

      <Card className="flex items-center gap-3">
        <div className="size-11 rounded-full bg-accent-soft" />
        <span className="font-display text-base">{seller.nickname}</span>
      </Card>

      <ListingActions listingId={listing.id} />
    </>
  );
}
