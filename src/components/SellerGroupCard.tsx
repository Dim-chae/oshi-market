import { Card } from "./Card";
import { GradeChips } from "./GradeChips";
import { PriceRow } from "./PriceRow";
import { Thumb } from "./Thumb";
import { listingName, won } from "@/lib/format";
import type { SellerGroup } from "@/lib/pricing";

export function SellerGroupCard({ group, onRemove }: { group: SellerGroup; onRemove?: (listingId: string) => void }) {
  const { seller, lines, discount, shippingFee, total, toFreeShipping } = group;
  const bundle = seller.bundleDiscount;

  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-display text-base">{seller.nickname}</h2>
        {bundle && (
          <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs text-warn">
            {bundle.minCount}개 이상 {Math.round(bundle.rate * 100)}% 할인
          </span>
        )}
      </div>
      <div className="flex flex-col gap-3">
        {lines.map(({ listing, product }) => (
          <div key={listing.id} className="flex items-center gap-2.5">
            <Thumb src={listing.photos[0]} type={product?.type} className="size-11 shrink-0 rounded-xl" />
            <div className="flex grow flex-col gap-1">
              <span className="text-sm">{listingName(listing, product)}</span>
              <GradeChips bodyGrade={listing.bodyGrade} boxGrade={listing.boxGrade} sealed={listing.sealed} />
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="text-sm">{won(listing.price)}</span>
              {onRemove && (
                <button onClick={() => onRemove(listing.id)} className="text-xs text-sub underline">
                  빼기
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
        {discount > 0 && <PriceRow label="묶음 할인" value={`-${won(discount)}`} tone="text-good" />}
        <PriceRow label="배송비" value={shippingFee === 0 ? "무료" : shippingFee} tone={shippingFee === 0 ? "text-good" : undefined} />
        {toFreeShipping !== null && (
          <p className="text-xs text-warn">{won(toFreeShipping)} 더 담으면 이 판매자 배송비 무료</p>
        )}
        <PriceRow label="이 판매자 합계" value={total} strong />
      </div>
    </Card>
  );
}
