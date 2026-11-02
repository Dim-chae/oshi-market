import { VerifiedBadge } from "@/components/VerifiedBadge";
import { Card } from "./Card";
import { GradeChips } from "./GradeChips";
import { PriceRow } from "./PriceRow";
import { Thumb } from "./Thumb";
import { listingName, won } from "@/lib/format";
import { groupShipFee, type SellerGroup } from "@/lib/pricing";
import { SHIP_METHOD_LABEL, type ShipMethod } from "@/lib/types";

export function SellerGroupCard({
  group,
  onRemove,
  onShipChange,
  footer,
}: {
  group: SellerGroup;
  onRemove?: (listingId: string) => void;
  onShipChange?: (method: ShipMethod) => void;
  footer?: React.ReactNode;
}) {
  const {
    seller,
    lines,
    discount,
    shippingFee,
    total,
    toFreeShipping,
    shipOptions,
    shipMethod,
  } = group;
  const bundle = seller.bundleDiscount;

  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-bold text-[15px]">{seller.nickname}<VerifiedBadge verified={seller.verified} /></h2>
        {bundle && (
          <span className="rounded bg-warn-soft px-2 py-0.5 text-xs text-warn">
            {bundle.minCount}개 이상 {Math.round(bundle.rate * 100)}% 할인
          </span>
        )}
      </div>
      <div className="flex flex-col gap-3">
        {lines.map(({ listing, product }) => (
          <div key={listing.id} className="flex items-center gap-2.5">
            <Thumb
              src={listing.photos[0]}
              type={product?.type}
              className="size-11 shrink-0 rounded"
            />
            <div className="flex grow flex-col gap-1">
              <span className="text-sm">{listingName(listing, product)}</span>
              <GradeChips listing={listing} />
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="text-sm">{won(listing.price)}</span>
              {onRemove && (
                <button
                  onClick={() => onRemove(listing.id)}
                  className="text-xs text-sub underline"
                >
                  빼기
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
        {discount > 0 && (
          <PriceRow
            label="묶음 할인"
            value={`-${won(discount)}`}
            tone="text-good"
          />
        )}
        {onShipChange && shipOptions.length > 1 && (
          <div className="mb-1 grid grid-cols-2 gap-1.5">
            {shipOptions.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onShipChange(m)}
                className={`rounded px-2 py-2 text-[13px] ${m === shipMethod ? "bg-ink font-bold text-white" : "bg-chip"}`}
              >
                {SHIP_METHOD_LABEL[m]} {won(groupShipFee(seller, lines, m))}
              </button>
            ))}
          </div>
        )}
        <PriceRow
          label={`배송비 (${SHIP_METHOD_LABEL[shipMethod]})`}
          value={shippingFee === 0 ? "무료" : shippingFee}
          tone={shippingFee === 0 ? "text-good" : undefined}
        />
        {toFreeShipping !== null && (
          <p className="text-xs text-warn">
            {won(toFreeShipping)} 더 담으면 무료배송
          </p>
        )}
        <PriceRow label="이 판매자 합계" value={total} strong />
      </div>
      {footer}
    </Card>
  );
}
