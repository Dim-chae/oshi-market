import { notFound } from "next/navigation";
import { Card } from "@/components/Card";
import { GradeChips } from "@/components/GradeChips";
import { Thumb } from "@/components/Thumb";
import { TopBar } from "@/components/TopBar";
import { ListingActions } from "./ListingActions";
import { getListingDetail, getSellerActiveCount } from "@/lib/data";
import { listingName, won } from "@/lib/format";
import { SHIP_METHOD_LABEL, STORE_LABEL, shipFeeOf } from "@/lib/types";

export default async function ListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getListingDetail(id);
  if (!detail) notFound();
  const { listing, product, seller } = detail;
  const sellingCount = await getSellerActiveCount(seller.id);
  const title = listingName(listing, product);

  return (
    <>
      <TopBar
        title="매물 상세"
        backHref={product ? `/products/${product.id}` : "/search"}
      />
      <div className="flex grow flex-col md:mt-6 md:grid md:grid-cols-2 md:items-start md:gap-10">
        {listing.photos.length > 0 ? (
          <div className="flex aspect-square snap-x snap-mandatory overflow-x-auto">
            {listing.photos.map((src, i) => (
              <Thumb
                key={src}
                src={src}
                alt={`매물 사진 ${i + 1}`}
                className="aspect-square w-full shrink-0 snap-center"
              />
            ))}
          </div>
        ) : (
          <Thumb type={product?.type} className="aspect-square w-full" />
        )}

        {/* 넓은 화면에선 사진 오른쪽 한 칸에 정보·메모·판매자·버튼 */}
        <div className="flex grow flex-col">
          <div className="flex flex-col gap-2.5 bg-card px-4 py-4 md:px-0 md:pt-0">
            <span className="text-[13px] text-sub">
              {listing.isSet
                ? `세트 · ${[...listing.setFranchises, ...listing.setCharacters].join(" · ")}`
                : // 상품 이름에 캐릭터가 들어 있으면 장르만
                  [
                    listing.franchiseName,
                    title.includes(listing.character ?? "")
                      ? null
                      : listing.character,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
            </span>
            <span className="font-bold text-lg">{title}</span>
            <span className="text-[22px] font-bold">{won(listing.price)}</span>
            <GradeChips listing={listing} />
          </div>

          {listing.memo && (
            <Card>
              <h2 className="mb-2 font-bold text-[15px]">판매자 메모</h2>
              <p className="text-sm">{listing.memo}</p>
            </Card>
          )}

          <Card className="flex items-center gap-3">
            <div className="size-11 rounded-full bg-accent-soft" />
            <div className="flex flex-col gap-0.5">
              <span className="font-bold text-[15px]">{seller.nickname}</span>
              <span className="text-xs text-sub">판매 중 {sellingCount}</span>
              {listing.shipMethods.map((m) => (
                <span key={m} className="text-xs text-sub">
                  {SHIP_METHOD_LABEL[m]} {won(shipFeeOf(listing, seller, m))}
                  {m === "half" &&
                    ` (${seller.storeChains.map((c) => STORE_LABEL[c]).join("·")})`}
                </span>
              ))}
            </div>
          </Card>

          {listing.status === "active" ? (
            <ListingActions
              listingId={listing.id}
              sellerUserId={seller.userId}
            />
          ) : (
            <p className="mt-auto bg-card py-4 text-center text-sm text-sub md:mt-4 md:bg-chip">
              {listing.status === "sold"
                ? "판매완료"
                : listing.status === "reserved"
                  ? "거래 중"
                  : "판매 중지"}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
