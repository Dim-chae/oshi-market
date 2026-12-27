import { displayPhotoUrl } from "@/lib/dev-supabase";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GradeChips } from "@/components/GradeChips";
import { ListingPhotos } from "@/components/ListingPhotos";
import { TopBar } from "@/components/TopBar";
import { ListingActions } from "./ListingActions";
import { getListingDetail, getSellerProfile } from "@/lib/data";
import { groupHref } from "@/lib/item-catalog";
import { listingName, won } from "@/lib/format";
import { ListingShipping } from "@/components/ListingShipping";
import { MetaLine } from "@/components/MetaLine";

export default async function ListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = await getListingDetail(id);
  if (!detail) notFound();
  const { listing, product, seller } = detail;
  const profile = await getSellerProfile(seller.id);
  const sellingCount = profile?.active ?? 0;
  const title = listingName(listing, product);

  return (
    <>
      <TopBar
        title="매물 상세"
        backHref={product ? `/products/${product.id}` : !listing.isSet && listing.title ? groupHref(listing) : "/search"}
      />
      <div className="flex grow flex-col md:mt-6 md:grid md:grid-cols-2 md:items-start md:gap-10">
        <div className="md:overflow-hidden md:rounded-[12px]">
          <ListingPhotos key={listing.id} photos={listing.photos} type={product?.type} />
        </div>

        {/* 사진 바로 아래 판매자, 그다음 상품 정보. 넓은 화면에선 사진 오른쪽 한 칸 */}
        <div className="flex grow flex-col">
          <Link
            href={`/sellers/${seller.id}`}
            className="flex items-center gap-3 border-b border-line bg-card px-4 py-3.5 md:order-2 md:mt-6 md:border-t md:px-0"
          >
            {seller.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={displayPhotoUrl(seller.avatarUrl)}
                alt=""
                className="size-10 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="size-10 shrink-0 rounded-full bg-chip" />
            )}
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-sm font-bold">{seller.nickname}<VerifiedBadge verified={seller.verified} /></span>
              {profile?.trustAvailable
                ? <MetaLine data-seller-trust className="text-xs text-sub" items={[`★ ${profile.rating?.toFixed(1) ?? "—"}`, `후기 ${profile.reviews.length}`, `거래 ${profile.completed}`]} />
                : <span className="text-xs text-sub">거래 정보 조회 불가</span>}
              <span className="text-xs text-sub">판매 중 {sellingCount}</span>
            </div>
            <span aria-hidden="true" className="ml-auto text-xl text-sub">
              ›
            </span>
          </Link>

          <div className="flex flex-col bg-card px-4 pt-5 pb-5 md:order-1 md:px-0 md:pt-0">
            <MetaLine
              className="text-meta text-sub"
              items={listing.isSet
                ? ["세트", ...listing.setFranchises, ...listing.setCharacters]
                : // 상품 이름에 캐릭터가 들어 있으면 장르만
                  [listing.franchiseName, title.includes(listing.character ?? "") ? null : listing.character]}
            />
            <span className="mt-1.5 text-xl font-bold leading-snug md:text-2xl">{title}</span>
            <span className="mt-3 text-[28px] font-extrabold leading-none tracking-tight tabular-nums">{won(listing.price)}</span>
            <div className="mt-3"><GradeChips listing={listing} /></div>
            <div className="mt-4"><ListingShipping listing={listing} seller={seller} /></div>
          </div>

          {listing.memo && (
            <section aria-label="판매자 메모" className="border-t-8 border-bg bg-card px-4 py-5 md:order-3 md:border-t md:border-line md:px-0">
              <h2 className="mb-2 text-md font-bold">판매자 메모</h2>
              <p className="whitespace-pre-wrap break-words text-sm leading-6">{listing.memo}</p>
            </section>
          )}

          <Link href={`/listings/${listing.id}/report`} className="inline-flex min-h-11 items-center self-end px-4 text-xs text-sub underline underline-offset-4 md:order-6 md:px-0">판매글 신고</Link>

          {listing.status === "active" ? (
            <ListingActions
              listingId={listing.id}
              sellerUserId={seller.userId}
            />
          ) : (
            <p className="mt-auto bg-card py-4 text-center text-sm text-sub md:order-5 md:mt-4 md:bg-chip">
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
