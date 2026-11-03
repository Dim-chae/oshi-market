import { won } from "@/lib/format";
import { SHIP_METHOD_LABEL, STORE_LABEL, shipFeeOf, type Listing, type Seller, type ShipMethod } from "@/lib/types";

export function ListingShipping({ listing, seller }: { listing: Listing; seller: Seller }) {
  const methods = (["normal", "half"] as ShipMethod[]).filter(method => listing.shipMethods.includes(method));
  const carriers = methods.includes("half") ? seller.storeChains.map(chain => STORE_LABEL[chain]).join("·") : "";
  const benefits = [
    seller.freeShippingOver ? `${won(seller.freeShippingOver)} 이상 무료배송` : null,
    seller.bundleDiscount ? `${seller.bundleDiscount.minCount}개 이상 ${Math.round(seller.bundleDiscount.rate * 100)}% 할인` : null,
  ].filter(Boolean);
  return <section aria-label="배송·혜택" className="mt-2 space-y-1.5 border-t border-line pt-3">
    {listing.quantity > 1 && <p className="text-xs text-ink/70">수량 {listing.quantity}개</p>}
    <dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
      {methods.map(method => {
        const fee = shipFeeOf(listing, seller, method);
        return <div key={method} className="flex items-baseline gap-1.5 whitespace-nowrap">
        <dt className="text-[13px] text-ink/70">{SHIP_METHOD_LABEL[method]}</dt>
        <dd className="text-[13px] font-medium tabular-nums">{fee === 0 ? "무료" : won(fee)}</dd>
      </div>;
      })}
    </dl>
    {(carriers || benefits.length > 0) && <div data-shipping-notes className="flex flex-wrap gap-x-3 gap-y-1 text-xs leading-relaxed text-ink/70">
      {carriers && <p><span className="sr-only">반값택배 발송 편의점: </span>{carriers}</p>}
      {benefits.length > 0 && <p>{benefits.join(" · ")}</p>}
    </div>}
  </section>;
}
