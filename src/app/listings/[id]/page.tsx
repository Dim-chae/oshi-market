import { notFound } from "next/navigation";
import { Card } from "@/components/Card";
import { GradeChips } from "@/components/GradeChips";
import { TopBar } from "@/components/TopBar";
import { getListing, getProduct, getSeller } from "@/lib/data";
import { won } from "@/lib/format";

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = getListing(id);
  if (!listing) notFound();
  const product = getProduct(listing.productId)!;
  const seller = getSeller(listing.sellerId);

  return (
    <>
      <TopBar title="매물 상세" backHref={`/products/${product.id}`} />
      <div className="flex aspect-square items-center justify-center bg-line text-sm text-sub">판매자 사진</div>

      <div className="flex flex-col gap-2.5 bg-card px-4 py-5">
        <span className="text-[13px] text-sub">치이카와</span>
        <span className="font-display text-xl">{product.name}</span>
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
        <span className="font-display text-base">{seller?.nickname}</span>
      </Card>

      <div className="sticky bottom-0 mt-auto border-t border-line bg-card p-4">
        <a
          href={listing.openChatUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-13 items-center justify-center rounded-2xl bg-accent font-bold text-white hover:bg-accent-dark"
        >
          오픈채팅으로 거래하기
        </a>
      </div>
    </>
  );
}
