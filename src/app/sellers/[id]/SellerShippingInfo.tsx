import { won } from "@/lib/format";
import { SHIP_METHOD_LABEL, SHIP_METHODS, STORE_LABEL, type Seller } from "@/lib/types";

type ShippingSeller = Pick<Seller, "shipFees" | "storeChains" | "freeShippingOver" | "bundleDiscount">;

export function SellerShippingInfo({ seller }: { seller: ShippingSeller }) {
  return (
    <section aria-label="배송 안내" className="mt-6 max-w-xl">
      <h2 className="mb-2 text-sm font-bold">배송 안내</h2>
      <dl className="grid grid-cols-2 divide-x divide-line rounded bg-chip py-4">
        {SHIP_METHODS.map((method) => (
          <div key={method} className="min-w-0 px-4">
            <dt className="text-[13px]">{SHIP_METHOD_LABEL[method]}</dt>
            <dd className="mt-1 text-lg font-bold tabular-nums">{won(seller.shipFees[method])}</dd>
            {method === "half" && seller.storeChains.length > 0 && (
              <dd className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-xs leading-relaxed">
                {seller.storeChains.map((chain) => <span key={chain}>{STORE_LABEL[chain]}</span>)}
              </dd>
            )}
          </div>
        ))}
      </dl>
      {!!(seller.freeShippingOver || seller.bundleDiscount) && (
        <ul aria-label="배송 및 묶음 혜택" className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13px] leading-relaxed">
          {!!seller.freeShippingOver && (
            <li className="flex flex-wrap gap-x-2">
              <span className="font-bold">무료배송</span>
              <span>{won(seller.freeShippingOver)} 이상 구매</span>
            </li>
          )}
          {seller.bundleDiscount && (
            <li className="flex flex-wrap gap-x-2">
              <span className="font-bold">묶음할인</span>
              <span>{seller.bundleDiscount.minCount}개 이상 {Math.round(seller.bundleDiscount.rate * 100)}% 할인</span>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
