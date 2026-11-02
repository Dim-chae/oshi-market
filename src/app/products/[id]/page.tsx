import { VerifiedBadge } from "@/components/VerifiedBadge";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/Card";
import { GradeChips } from "@/components/GradeChips";
import { Thumb } from "@/components/Thumb";
import { TopBar } from "@/components/TopBar";
import { WishButton } from "@/components/WishButton";
import { getFranchises, getProduct, getProductListings } from "@/lib/data";
import { won } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { GOODS_TYPE_LABEL } from "@/lib/types";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [product, listings] = await Promise.all([
    getProduct(id),
    getProductListings(id),
  ]);
  const franchise =
    (await getFranchises()).find((f) => f.id === product?.franchiseId)?.name ??
    "";
  if (!product) notFound();
  const { data: counts } = await supabase.rpc("product_wish_counts", {
    p_ids: [id],
  });
  const waiting = Number(counts?.[0]?.n ?? 0);

  return (
    <>
      <TopBar title="상품" backHref="/search" />
      <div className="md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-10 md:pt-6">
        <div className="flex items-center gap-4 bg-card px-4 py-5 md:flex-col md:items-start md:p-0">
          {product.photo?.trim() && (
            <Thumb
              src={product.photo}
              alt={product.name}
              fit="contain"
              type={product.type}
              className="size-24 shrink-0 rounded md:aspect-square md:h-auto md:w-full"
            />
          )}
          <div className="flex flex-col gap-1">
            <span className="text-xs text-sub">
              {[product.character, GOODS_TYPE_LABEL[product.type]]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <span className="font-bold text-lg">{product.name}</span>
            {waiting > 0 && (
              <span className="text-[13px] font-bold text-point">
                {waiting}명이 찾는 중
              </span>
            )}
            <div className="mt-1">
              <WishButton
                productId={product.id}
                productName={product.name}
                franchise={franchise}
              />
            </div>
          </div>
        </div>

        <Card className="md:pt-0">
          <div className="mb-3 flex items-baseline gap-2">
            <h2 className="font-bold text-[15px]">매물 {listings.length}</h2>
            <span className="text-xs text-sub">싼 순</span>
          </div>
          {listings.length === 0 && (
            <p className="py-6 text-center text-sm text-sub">
              판매 중인 매물 없음
            </p>
          )}
          <div className="flex flex-col gap-2">
            {listings.map(({ listing: l, seller }) => (
              <Link
                key={l.id}
                href={`/listings/${l.id}`}
                className="flex items-center gap-2.5 rounded border border-line p-3"
              >
                <Thumb
                  src={l.photos[0]}
                  type={product.type}
                  className="size-12 shrink-0 rounded"
                />
                <div className="flex min-w-0 grow flex-col gap-1">
                  <GradeChips listing={l} />
                  <span className="text-[13px] text-sub">
                    {seller.nickname}<VerifiedBadge verified={seller.verified} />
                    {l.quantity > 1 && ` · ${l.quantity}개`}
                  </span>
                </div>
                <span className="text-[15px] font-bold">{won(l.price)}</span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
