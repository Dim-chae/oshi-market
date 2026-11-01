import { notFound } from "next/navigation";
import { ListingCard } from "@/components/ListingCard";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { getFeed, getSellerProfile } from "@/lib/data";
import { won } from "@/lib/format";
import { SHIP_METHOD_LABEL, SHIP_METHODS, STORE_LABEL } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SellerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [profile, items] = await Promise.all([
    getSellerProfile(id),
    getFeed({ sellerId: id, limit: 120 }),
  ]);
  if (!profile) notFound();
  const { seller, active, completed, reviews, rating } = profile;

  return (
    <>
      <TopBar title="판매자" />
      <section className="bg-card px-4 py-5 md:px-0">
        <div className="flex items-center gap-4">
          {seller.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={seller.avatarUrl}
              alt=""
              className="size-16 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div className="size-16 shrink-0 rounded-full bg-chip" />
          )}
          <div className="flex flex-col gap-1">
            <span className="text-lg font-bold">{seller.nickname}</span>
            <span className="text-[13px] text-sub">
              {rating !== null && (
                <span className="mr-1.5 font-bold text-ink">
                  ★ {rating.toFixed(1)} · 후기 {reviews.length} ·
                </span>
              )}
              판매 중 {active} · 거래 완료 {completed}
            </span>
          </div>
        </div>
        <dl className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3 text-[13px]">
          {SHIP_METHODS.map((m) => (
            <div key={m} className="flex gap-3">
              <dt className="w-16 shrink-0 text-sub">{SHIP_METHOD_LABEL[m]}</dt>
              <dd>
                {won(seller.shipFees[m])}
                {m === "half" && (
                  <span className="ml-1.5 text-sub">
                    {seller.storeChains.map((c) => STORE_LABEL[c]).join("·")}
                  </span>
                )}
              </dd>
            </div>
          ))}
          {(seller.freeShippingOver || seller.bundleDiscount) && (
            <div className="flex gap-3">
              <dt className="w-16 shrink-0 text-sub">혜택</dt>
              <dd>
                {[
                  seller.freeShippingOver &&
                    `${won(seller.freeShippingOver)} 이상 무료배송`,
                  seller.bundleDiscount &&
                    `${seller.bundleDiscount.minCount}개 이상 ${Math.round(seller.bundleDiscount.rate * 100)}% 할인`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section className="mt-2 grow bg-card px-4 pt-4 pb-8 md:mt-0 md:px-0">
        <h2 className="mb-3 text-base font-bold">
          판매 중 <span className="font-normal text-sub">{items.length}</span>
        </h2>
        {items.length === 0 ? (
          <p className="py-12 text-center text-sm text-sub">
            판매 중인 매물 없음
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-5 md:gap-x-4">
            {items.map((item) => (
              <ListingCard key={item.listing.id} item={item} />
            ))}
          </div>
        )}
      </section>
      {reviews.length > 0 && (
        <section className="mt-2 bg-card px-4 pt-4 pb-6 md:mt-0 md:px-0">
          <h2 className="mb-2 text-base font-bold">
            후기 <span className="font-normal text-sub">{reviews.length}</span>
          </h2>
          {reviews.map((r, i) => (
            <div key={i} className="border-b border-line py-3 last:border-b-0">
              <p className="flex items-center gap-2 text-[13px]">
                <span className="text-point">{"★".repeat(r.rating)}</span>
                <span className="text-sub">{r.nickname}</span>
              </p>
              {r.body && <p className="mt-1 text-sm">{r.body}</p>}
            </div>
          ))}
        </section>
      )}
      <TabBar current="" />
    </>
  );
}
