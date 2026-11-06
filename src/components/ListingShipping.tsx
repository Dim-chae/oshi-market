import { won } from "@/lib/format";
import { SHIP_METHOD_LABEL, STORE_LABEL, shipFeeOf, type Listing, type Seller, type ShipMethod } from "@/lib/types";

export function ListingShipping({ listing, seller }: { listing: Listing; seller: Seller }) {
  const methods = (["normal", "half"] as ShipMethod[]).filter(method => listing.shipMethods.includes(method));
  const carriers = methods.includes("half") ? seller.storeChains.map(chain => STORE_LABEL[chain]).join("·") : "";
  const benefits = [
    seller.freeShippingOver ? `${won(seller.freeShippingOver)} 이상 무료배송` : null,
    seller.bundleDiscount ? `${seller.bundleDiscount.minCount}개 이상 ${Math.round(seller.bundleDiscount.rate * 100)}% 할인` : null,
  ].filter(Boolean);
  return <section aria-label="배송·혜택" className="mt-2 space-y-3 border-t border-line pt-3">
    {listing.quantity > 1 && <p className="text-xs text-ink/70">수량 {listing.quantity}개</p>}
    <dl className="grid max-w-sm grid-cols-2 items-start gap-x-6 gap-y-3">
      {methods.map(method => {
        const fee = shipFeeOf(listing, seller, method);
        return <div key={method} className="grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1 leading-6">
        <dt className="whitespace-nowrap text-[13px] text-ink/70">{SHIP_METHOD_LABEL[method]}</dt>
        <dd className="whitespace-nowrap text-[13px] font-medium tabular-nums">{fee === 0 ? "무료" : won(fee)}</dd>
        {method === "half" && carriers && <dd data-shipping-carriers className="col-span-2 whitespace-nowrap text-xs leading-5 text-ink/70"><span className="sr-only">반값택배 발송 편의점: </span>{carriers}</dd>}
      </div>;
      })}
    </dl>
    {benefits.length > 0 && <div data-shipping-notes className="flex flex-wrap gap-x-3 gap-y-1 text-xs leading-5 text-ink/70">
      {benefits.length > 0 && <p>{benefits.join(" · ")}</p>}
    </div>}
  </section>;
}
