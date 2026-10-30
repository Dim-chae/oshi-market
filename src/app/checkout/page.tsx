"use client";

import { useRouter } from "next/navigation";
import { Card } from "@/components/Card";
import { useCart } from "@/components/CartProvider";
import { PriceRow } from "@/components/PriceRow";
import { SellerGroupCard } from "@/components/SellerGroupCard";
import { TopBar } from "@/components/TopBar";
import { won } from "@/lib/format";
import { useCartSummary } from "@/components/useCartSummary";

export default function CheckoutPage() {
  const { clear } = useCart();
  const router = useRouter();
  const { cart, loading } = useCartSummary();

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
        <SellerGroupCard key={g.seller.id} group={g} />
      ))}

      <Card className="flex flex-col gap-1.5">
        <PriceRow label="상품·배송비" value={cart.subtotal} />
        <PriceRow label="안전결제 수수료" value={cart.buyerFee} />
        <PriceRow label="결제 금액" value={cart.total} strong />
        <p className="mt-2 text-xs text-sub">
          돈은 오시마켓이 보관하고 있다가, 받은 물건을 확인하고 구매확정하면 판매자에게 보내요
        </p>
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
          {won(cart.total)} 결제하기 (테스트)
        </button>
      </div>
    </>
  );
}
