import { TraderReport } from "@/components/TraderReport";
import { displayPhotoUrl } from "@/lib/dev-supabase";
import { SellerProfileEditLink } from "@/components/SellerProfileEditLink";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { notFound } from "next/navigation";
import { SellerListings } from "./SellerListings";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { getFeed, getSellerProfile } from "@/lib/data";
import { MetaLine } from "@/components/MetaLine";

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
                src={displayPhotoUrl(seller.avatarUrl)}
                alt=""
                className="size-16 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="size-16 shrink-0 rounded-full bg-chip" />
            )}
            <div className="flex min-w-0 flex-col gap-1">
              <span className="break-words text-lg font-bold">{seller.nickname}<VerifiedBadge verified={seller.verified} /></span>
              <MetaLine className="text-meta text-sub" items={[
                rating !== null && <span className="font-bold text-ink">★ {rating.toFixed(1)}</span>,
                rating !== null && `후기 ${reviews.length}`,
                `판매 중 ${active}`,
                `거래 완료 ${completed}`,
              ]} />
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
      </section>

      <TraderReport sellerId={seller.id} targetUserId={seller.userId ?? null} />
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
              <p className="flex items-center gap-2 text-meta">
                <span className="text-ink">{"★".repeat(r.rating)}</span>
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
