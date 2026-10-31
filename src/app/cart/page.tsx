"use client";

import Link from "next/link";
import { Card } from "@/components/Card";
import { useCart } from "@/components/CartProvider";
import { PriceRow } from "@/components/PriceRow";
import { SellerGroupCard } from "@/components/SellerGroupCard";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { won } from "@/lib/format";
import { useCartSummary } from "@/components/useCartSummary";
import { BUYER_FEE_RATE } from "@/lib/pricing";

export default function CartPage() {
  const { remove } = useCart();
  const { cart, loading } = useCartSummary();

  return (
    <>
      <TopBar title="장바구니" />
      {loading ? (
        <p className="py-10 text-center text-sm text-sub">불러오는 중</p>
      ) : cart.groups.length === 0 ? (
        <Card>
          <p className="py-8 text-center text-sm text-sub">장바구니가 비어 있어요</p>
          <Link href="/search" className="block text-center text-sm text-accent">
            매물 보러 가기
          </Link>
        </Card>
      ) : (
        <>
          <p className="mx-4 mt-3 text-[13px] text-sub">같은 판매자 거는 배송비 한 번만 내요</p>
          {cart.groups.map((g) => (
            <SellerGroupCard key={g.seller.id} group={g} onRemove={remove} />
          ))}
          <Card className="flex flex-col gap-1.5">
            <PriceRow label="상품·배송비" value={cart.subtotal} />
            <PriceRow label={`안전결제 수수료 ${Math.round(BUYER_FEE_RATE * 100)}%`} value={cart.buyerFee} />
            <p className="mt-1 text-xs text-sub">배송 방법과 결제 방법은 다음 단계에서 고를 수 있어요</p>
          </Card>
        </>
      )}
      <TabBar current="/cart">
        {cart.groups.length > 0 && (
          <div className="flex items-center gap-3 border-t border-line bg-card p-4">
            <span className="grow text-base font-bold">총 {won(cart.total)}</span>
            <Link href="/checkout" className="flex h-12 items-center rounded-2xl bg-accent px-6 font-bold text-white hover:bg-accent-dark">
              결제하기
            </Link>
          </div>
        )}
      </TabBar>
    </>
  );
}
