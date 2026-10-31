import { notFound } from "next/navigation";
import { Card } from "@/components/Card";
import { GradeChips } from "@/components/GradeChips";
import { Thumb } from "@/components/Thumb";
import { TopBar } from "@/components/TopBar";
import { ListingActions } from "./ListingActions";
import { getListingDetail, getSellerActiveCount } from "@/lib/data";
import { listingName, won } from "@/lib/format";
import { SHIP_METHOD_LABEL, STORE_LABEL, shipFeeOf } from "@/lib/types";

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getListingDetail(id);
  if (!detail) notFound();
  const { listing, product, seller } = detail;
  const sellingCount = await getSellerActiveCount(seller.id);

  return (
    <>
      <TopBar title="매물 상세" backHref={product ? `/products/${product.id}` : "/search"} />
      {listing.photos.length > 0 ? (
        <div className="flex aspect-square snap-x snap-mandatory overflow-x-auto">
          {listing.photos.map((src, i) => (
            <Thumb key={src} src={src} alt={`매물 사진 ${i + 1}`} className="aspect-square w-full shrink-0 snap-center" />
          ))}
        </div>
      ) : (
        <Thumb type={product?.type} className="aspect-square w-full" />
      )}

      <div className="flex flex-col gap-2.5 bg-card px-4 py-5">
        <span className="text-[13px] text-sub">
          {listing.isSet
            ? `세트 · ${[...listing.setFranchises, ...listing.setCharacters].join(" · ")}`
            : [listing.franchiseName, listing.character].filter(Boolean).join(" · ")}
        </span>
        <span className="font-display text-xl">{listingName(listing, product)}</span>
        <span className="text-[22px] font-bold">{won(listing.price)}</span>
        <GradeChips listing={listing} />
      </div>

      {listing.memo && (
        <Card>
          <h2 className="mb-2 font-display text-base">판매자 메모</h2>
          <p className="text-sm">{listing.memo}</p>
        </Card>
      )}

      <Card className="flex items-center gap-3">
        <div className="size-11 rounded-full bg-accent-soft" />
        <div className="flex flex-col gap-0.5">
          <span className="font-display text-base">{seller.nickname}</span>
          <span className="text-xs text-sub">판매 중 {sellingCount}</span>
          <span className="text-xs text-sub">
            {listing.shipMethods
              .map(
                (m) =>
                  `${SHIP_METHOD_LABEL[m]} ${won(shipFeeOf(listing, seller, m))}` +
                  (m === "half" ? ` (${seller.storeChains.map((c) => STORE_LABEL[c]).join("·")})` : ""),
              )
              .join(" · ")}
          </span>
        </div>
      </Card>

      {listing.status === "active" ? (
        <ListingActions listingId={listing.id} sellerUserId={seller.userId} />
      ) : (
        <p className="mt-auto bg-card py-5 text-center text-sm text-sub">
          {listing.status === "sold"
            ? "판매완료된 매물이에요"
            : listing.status === "reserved"
              ? "거래 중인 매물이에요"
              : "지금은 판매하지 않는 매물이에요"}
        </p>
      )}
    </>
  );
}
