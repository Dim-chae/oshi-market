"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/Card";
import { useCart } from "@/components/CartProvider";
import { PriceRow } from "@/components/PriceRow";
import { SellerGroupCard } from "@/components/SellerGroupCard";
import { TopBar } from "@/components/TopBar";
import { won } from "@/lib/format";
import { useCartSummary } from "@/components/useCartSummary";
import { BUYER_FEE_RATE, type PaymentMethod } from "@/lib/pricing";
import type { ShipMethod } from "@/lib/types";

const PAYMENTS: { value: PaymentMethod; label: string; hint: string }[] = [
  {
    value: "safe",
    label: `안전결제 (수수료 ${Math.round(BUYER_FEE_RATE * 100)}%)`,
    hint: "돈은 오시마켓이 보관하고 있다가, 받은 물건을 확인하고 구매확정하면 판매자에게 보내요",
  },
  {
    value: "direct",
    label: "판매자에게 직접 계좌이체 (수수료 없음)",
    hint: "",
  },
];

export default function CheckoutPage() {
  const { clear } = useCart();
  const router = useRouter();
  const [ship, setShip] = useState<Record<string, ShipMethod>>({});
  const [payment, setPayment] = useState<PaymentMethod>("safe");
  const { cart, loading } = useCartSummary({ ship, payment });

  return (
    <>
      <TopBar title="주문하기" backHref="/cart" />
      <Card>
        <h2 className="mb-3 font-display text-[17px]">받는 곳</h2>
        <div className="flex flex-col gap-2">
          <input placeholder="받는 사람" className="h-11 rounded-xl border border-line px-3 text-sm" />
          <input placeholder="연락처" inputMode="tel" className="h-11 rounded-xl border border-line px-3 text-sm" />
          <input placeholder="주소" className="h-11 rounded-xl border border-line px-3 text-sm" />
        </div>
      </Card>

      {cart.groups.map((g) => (
        <SellerGroupCard
          key={g.seller.id}
          group={g}
          onShipChange={(m) => setShip((prev) => ({ ...prev, [g.seller.id]: m }))}
        />
      ))}

      <Card>
        <h2 className="mb-3 font-display text-[17px]">결제 방법</h2>
        <div className="flex flex-col gap-2">
          {PAYMENTS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setPayment(p.value)}
              className={`rounded-2xl border px-3 py-3 text-left text-sm ${
                p.value === payment ? "border-2 border-accent bg-accent-soft font-bold" : "border-line"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {payment === "safe" ? (
          <p className="mt-2 text-xs text-sub">{PAYMENTS[0].hint}</p>
        ) : (
          <div className="mt-3 rounded-xl bg-warn-soft p-3 text-xs leading-relaxed text-warn">
            <b>안전거래 보호를 받을 수 없어요.</b> 물건이 안 오거나 설명과 다르게 와도 오시마켓이 환불을 도와드릴 수
            없어요. 판매자 계좌는 판매자가 주문을 수락하면 알려드려요.
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-1.5">
        <PriceRow label="상품·배송비" value={cart.subtotal} />
        {payment === "safe" && <PriceRow label="안전결제 수수료" value={cart.buyerFee} />}
        <PriceRow label="결제 금액" value={cart.total} strong />
      </Card>

      <div className="sticky bottom-0 mt-auto border-t border-line bg-card p-4">
        <button
          disabled={loading || cart.groups.length === 0}
          onClick={() => {
            clear();
            router.push("/checkout/done");
          }}
          className="h-13 w-full rounded-2xl bg-accent font-bold text-white hover:bg-accent-dark disabled:opacity-40"
        >
          {payment === "safe" ? `${won(cart.total)} 결제하기 (테스트)` : `${won(cart.total)} 주문하기 (테스트)`}
        </button>
      </div>
    </>
  );
}
