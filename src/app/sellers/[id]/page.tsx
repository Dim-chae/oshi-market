import { SellerProfileEditLink } from "@/components/SellerProfileEditLink";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { notFound } from "next/navigation";
import { SellerListings } from "./SellerListings";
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
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-1 items-center gap-3">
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
            <div className="flex min-w-0 flex-col gap-1">
              <span className="break-words text-lg font-bold">{seller.nickname}<VerifiedBadge verified={seller.verified} /></span>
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
          <SellerProfileEditLink userId={seller.userId} />
        </div>
        {seller.bio && <p className="mt-4 max-w-prose whitespace-pre-wrap break-words text-sm leading-relaxed">{seller.bio}</p>}
        {!!seller.profileGenres?.length && (
          <ul aria-label="프로필 장르" className="mt-3 flex flex-wrap gap-2">
            {seller.profileGenres.map((genre) => <li key={genre} className="max-w-full break-words rounded border border-line px-2.5 py-1 text-xs">{genre}</li>)}
          </ul>
        )}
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
        <SellerListings items={items} />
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
