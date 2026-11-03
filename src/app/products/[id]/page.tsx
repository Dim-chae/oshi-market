import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogPrice } from "@/components/CatalogPrice";
import { ProductOffers } from "@/components/ProductOffers";
import { Thumb } from "@/components/Thumb";
import { TopBar } from "@/components/TopBar";
import { WishButton } from "@/components/WishButton";
import { getFranchises, getProduct, getProductListings, getRecentTrades } from "@/lib/data";
import { won } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { GOODS_TYPE_LABEL } from "@/lib/types";
import { compareOffers } from "@/lib/product-comparison";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [product, listings, trades] = await Promise.all([
    getProduct(id),
    getProductListings(id),
    getRecentTrades([id]),
  ]);
  const franchise =
    (await getFranchises()).find((f) => f.id === product?.franchiseId)?.name ??
    "";
  if (!product) notFound();
  const { data: counts } = await supabase.rpc("product_wish_counts", {
    p_ids: [id],
  });
  const waiting = Number(counts?.[0]?.n ?? 0);
  const available = compareOffers(listings,"all","price");
  const metadata = [["시리즈", product.series], ["옵션", product.variant], ["상품코드", product.catalogCode]].filter(([, value]) => value);

  return (
    <>
      <TopBar title="상품" backHref="/search" />
      <div className={`bg-card px-4 py-5 md:grid md:gap-10 md:px-0 md:py-6 ${product.photo?.trim()?"md:grid-cols-2":""}`}>
          {product.photo?.trim() && (
            <Thumb
              src={product.photo}
              alt={product.name}
              fit="contain"
              type={product.type}
              className="mx-auto aspect-square max-h-80 w-full rounded md:max-h-[420px]"
            />
          )}
          <div className={`flex min-w-0 flex-col gap-2 md:justify-center ${product.photo?.trim() ? "mt-5 md:mt-0" : ""}`}>
            <span className="text-xs text-ink/70">
              {[franchise, product.character, GOODS_TYPE_LABEL[product.type]]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <div className="relative pr-12">
              <h1 className="min-w-0 break-words text-2xl font-bold leading-snug">{product.name}</h1>
              <div className="absolute -top-1 right-0"><WishButton productId={product.id} productName={product.name} franchise={franchise} /></div>
            </div>
            {product.originalName && <p className="text-sm text-ink/70">{product.originalName}</p>}
            {metadata.length > 0 && <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-[13px]">
              {metadata.map(([label,value])=><div key={label} className="contents"><dt className="text-ink/70">{label}</dt><dd className="break-all">{value}</dd></div>)}
            </dl>}
            <div className="mt-1">
              <p className="text-[13px] text-ink/70">{available.length?"판매 최저가": trades.length ? "판매 매물 없음" : "판매 중인 매물 없음"}</p>
              {!available.length && trades[0] && <div className="mt-1 space-y-1"><CatalogPrice minPrice={null} recentTrade={trades[0]} /></div>}
              {available.length>0 && <p className="mt-1 text-3xl font-bold tabular-nums">{won(available[0].listing.price)}<span className="ml-2 text-xs font-normal text-ink/70">배송비 별도</span></p>}
            </div>
            {waiting > 0 && (
              <span className="text-[13px] font-bold text-point">
                {waiting}명이 찾는 중
              </span>
            )}
            <Link href={`/sell?product=${encodeURIComponent(product.id)}`} className="mt-2 inline-flex min-h-11 items-center justify-center self-start rounded border border-ink px-4 text-sm font-medium hover:bg-chip focus-visible:outline-2">이 상품 판매</Link>
          </div>
      </div>
      <ProductOffers offers={listings} />
    </>
  );
}
