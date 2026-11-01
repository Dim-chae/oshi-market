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

export default function CartPage() {
  const { remove, setShip } = useCart();
  // 수수료는 결제 방법 고를 때 보여준다
  const { cart, loading } = useCartSummary({ payment: "direct" });

  return (
    <>
      <TopBar title="장바구니" />
      {loading ? (
        <p className="py-10 text-center text-sm text-sub">불러오는 중</p>
      ) : cart.groups.length === 0 ? (
        <Card>
          <p className="py-8 text-center text-sm text-sub">담은 상품 없음</p>
          <Link
            href="/search"
            className="block text-center text-sm text-accent"
          >
            매물 보러 가기
          </Link>
        </Card>
      ) : (
        <>
          {cart.groups.map((g) => (
            <SellerGroupCard
              key={g.seller.id}
              group={g}
              onRemove={remove}
              onShipChange={(m) => setShip(g.seller.id, m)}
            />
          ))}
          <Card className="flex flex-col gap-1.5">
            <PriceRow label="상품·배송비" value={cart.subtotal} strong />
          </Card>
        </>
      )}
      <TabBar current="/cart">
        {cart.groups.length > 0 && (
          <div className="flex items-center gap-3 border-t border-line bg-card p-4">
            <span className="grow text-base font-bold">
              총 {won(cart.total)}
            </span>
            <Link
              href="/checkout"
              className="flex h-12 items-center rounded bg-accent px-6 font-bold text-white hover:bg-accent-dark"
            >
              결제하기
            </Link>
          </div>
        )}
      </TabBar>
    </>
  );
}
