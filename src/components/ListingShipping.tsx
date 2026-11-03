import { won } from "@/lib/format";
import { SHIP_METHOD_LABEL, STORE_LABEL, shipFeeOf, type Listing, type Seller, type ShipMethod } from "@/lib/types";

export function ListingShipping({ listing, seller }: { listing: Listing; seller: Seller }) {
  const methods = (["normal", "half"] as ShipMethod[]).filter(method => listing.shipMethods.includes(method));
  const benefits = [
    seller.freeShippingOver ? `${won(seller.freeShippingOver)} 이상 무료배송` : null,
    seller.bundleDiscount ? `${seller.bundleDiscount.minCount}개 이상 ${Math.round(seller.bundleDiscount.rate * 100)}% 할인` : null,
  ].filter(Boolean);
  return <section aria-label="배송·혜택" className="mt-2 space-y-2 border-t border-line pt-3">
    {listing.quantity > 1 && <p className="text-xs text-ink/70">수량 {listing.quantity}개</p>}
    <dl className="grid grid-cols-2 gap-2">
      {methods.map(method => <div key={method} className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 rounded bg-chip px-3 py-2.5">
        <dt className="text-xs text-ink/70">{SHIP_METHOD_LABEL[method]}</dt>
        <dd className="text-sm font-medium tabular-nums">{won(shipFeeOf(listing, seller, method))}</dd>
      </div>)}
    </dl>
    {methods.includes("half") && seller.storeChains.length > 0 && <p className="text-xs text-ink/70">{seller.storeChains.map(chain => STORE_LABEL[chain]).join(" · ")}</p>}
    {benefits.length > 0 && <p className="text-xs text-ink/70">{benefits.join(" · ")}</p>}
  </section>;
}
