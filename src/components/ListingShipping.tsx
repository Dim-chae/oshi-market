import { won } from "@/lib/format";
import { SHIP_METHOD_LABEL, STORE_LABEL, shipFeeOf, type Listing, type Seller, type StoreChain, type ShipMethod } from "@/lib/types";

const CARRIER_COLOR: Record<StoreChain, string> = {
  gs: "border-sky-200 bg-sky-50 text-sky-800",
  cu: "border-violet-200 bg-violet-50 text-violet-800",
  seven: "border-emerald-200 bg-emerald-50 text-emerald-800",
};

export function ListingShipping({ listing, seller }: { listing: Listing; seller: Seller }) {
  const methods = (["normal", "half"] as ShipMethod[]).filter(method => listing.shipMethods.includes(method));
  const benefits = [
    seller.freeShippingOver ? `${won(seller.freeShippingOver)} 이상 무료배송` : null,
    seller.bundleDiscount ? `${seller.bundleDiscount.minCount}개 이상 ${Math.round(seller.bundleDiscount.rate * 100)}% 할인` : null,
  ].filter(Boolean);
  return <section aria-label="배송·혜택" className="mt-2 space-y-1.5 border-t border-line pt-3">
    {listing.quantity > 1 && <p className="text-xs text-sub">수량 {listing.quantity}개</p>}
    <dl className="space-y-1.5">
      {methods.map(method => {
        const fee = shipFeeOf(listing, seller, method);
        return <div key={method} className="grid grid-cols-[max-content_max-content_minmax(0,1fr)] items-center gap-x-2 leading-6">
        <dt className="whitespace-nowrap text-meta leading-6 text-sub">{SHIP_METHOD_LABEL[method]}</dt>
        <dd className="whitespace-nowrap text-meta leading-6 font-medium tabular-nums">{fee === 0 ? "무료" : won(fee)}</dd>
        {method === "half" && seller.storeChains.length > 0 && <dd data-shipping-carriers className="flex flex-wrap items-center gap-1 text-2xs leading-4">
          <span className="sr-only">반값택배 발송 편의점: </span>
          {seller.storeChains.map(chain => <span key={chain} data-carrier={chain} className={`whitespace-nowrap rounded border px-1.5 py-px ${CARRIER_COLOR[chain]}`}>{STORE_LABEL[chain]}</span>)}
        </dd>}
      </div>;
      })}
    </dl>
    {benefits.length > 0 && <div data-shipping-notes className="flex flex-wrap gap-x-3 gap-y-1 text-xs leading-5 text-sub">
      {benefits.map(benefit => <p key={benefit}>{benefit}</p>)}
    </div>}
  </section>;
}
