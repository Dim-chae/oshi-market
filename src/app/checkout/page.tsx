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
import Link from "next/link";
import { useAuth } from "@/components/useAuth";
import { supabase } from "@/lib/supabase";
import { BUYER_FEE_RATE, type PaymentMethod } from "@/lib/pricing";
import { STORE_LABEL, type StoreChain } from "@/lib/types";

const PAYMENTS: { value: PaymentMethod; label: string }[] = [
  {
    value: "safe",
    label: `안전결제 (수수료 ${Math.round(BUYER_FEE_RATE * 100)}%)`,
  },
  {
    value: "direct",
    label: "판매자에게 직접 계좌이체 (수수료 없음)",
  },
];

export default function CheckoutPage() {
  const { clear } = useCart();
  const router = useRouter();
  const { setShip } = useCart();
  // 반값택배면 판매자별로 받을 편의점·점포
  const [pickup, setPickup] = useState<Record<string, string>>({});
  const [chain, setChain] = useState<Record<string, StoreChain>>({});
  const [payment, setPayment] = useState<PaymentMethod>("safe");
  const [recipient, setRecipient] = useState({ name: "", phone: "", address: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const user = useAuth();
  const { cart, loading, preferred } = useCartSummary({ payment });
  // 받을 편의점: 고른 것 → 선호 편의점 → 판매자가 켜둔 첫 번째
  const chainOf = (g: (typeof cart.groups)[number]) => {
    const options = g.seller.storeChains;
    const picked = chain[g.seller.id];
    if (picked && options.includes(picked)) return picked;
    return preferred && options.includes(preferred) ? preferred : options[0];
  };
  const needsAddress = cart.groups.some((g) => g.shipMethod === "normal");

  return (
    <>
      <TopBar title="주문하기" backHref="/cart" />
      <Card>
        <h2 className="mb-3 font-display text-[17px]">받는 곳</h2>
        <div className="flex flex-col gap-2">
          <input
            value={recipient.name}
            onChange={(e) => setRecipient({ ...recipient, name: e.target.value })}
            placeholder="받는 사람"
            className="h-11 rounded-xl border border-line px-3 text-sm"
          />
          <input
            value={recipient.phone}
            onChange={(e) => setRecipient({ ...recipient, phone: e.target.value })}
            placeholder="연락처"
            inputMode="tel"
            className="h-11 rounded-xl border border-line px-3 text-sm"
          />
          {needsAddress && (
            <input
              value={recipient.address}
              onChange={(e) => setRecipient({ ...recipient, address: e.target.value })}
              placeholder="주소"
              className="h-11 rounded-xl border border-line px-3 text-sm"
            />
          )}
        </div>
      </Card>

      {cart.groups.map((g) => (
        <SellerGroupCard
          key={g.seller.id}
          group={g}
          onShipChange={(m) => setShip(g.seller.id, m)}
          footer={
            g.shipMethod === "half" && (
              <div className="mt-3 flex flex-col gap-2">
                <div className="flex gap-1.5">
                  {g.seller.storeChains.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setChain({ ...chain, [g.seller.id]: c })}
                      className={`flex-1 rounded-xl py-2 text-[13px] ${
                        c === chainOf(g) ? "bg-ink font-bold text-white" : "bg-chip"
                      }`}
                    >
                      {STORE_LABEL[c]}
                    </button>
                  ))}
                </div>
                <input
                  value={pickup[g.seller.id] ?? ""}
                  onChange={(e) => setPickup({ ...pickup, [g.seller.id]: e.target.value })}
                  placeholder={`받을 ${STORE_LABEL[chainOf(g)]} 점포 (예: 전주효자점)`}
                  className="h-11 w-full rounded-xl border border-line px-3 text-sm"
                />
              </div>
            )
          }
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
        {payment === "direct" && (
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
        {error && <p className="mb-2 text-center text-xs text-accent">{error}</p>}
        {user === null ? (
          <Link
            href="/login?next=/checkout"
            className="flex h-13 w-full items-center justify-center rounded-2xl bg-accent font-bold text-white"
          >
            로그인하고 주문하기
          </Link>
        ) : (
        <button
          disabled={
            busy ||
            loading ||
            cart.groups.length === 0 ||
            !recipient.name.trim() ||
            !recipient.phone.trim() ||
            (needsAddress && !recipient.address.trim()) ||
            cart.groups.some((g) => g.shipMethod !== "normal" && !pickup[g.seller.id]?.trim())
          }
          onClick={async () => {
            setBusy(true);
            setError("");
            // 판매자마다 주문 하나
            for (const g of cart.groups) {
              const { error } = await supabase.rpc("place_order", {
                p_seller_id: g.seller.id,
                p_listing_ids: g.lines.map((l) => l.listing.id),
                p_ship_method: g.shipMethod,
                p_payment_method: payment,
                p_name: recipient.name.trim(),
                p_phone: recipient.phone.trim(),
                p_address: g.shipMethod === "normal" ? recipient.address.trim() : "",
                p_pickup_chain: g.shipMethod === "half" ? chainOf(g) : null,
                p_pickup_store: g.shipMethod === "half" ? pickup[g.seller.id].trim() : null,
              });
              if (error) {
                setBusy(false);
                setError(
                  error.message.includes("own")
                    ? `${g.seller.nickname} 매물은 내 매물이라 살 수 없어요`
                    : error.message.includes("too many")
                      ? `${g.seller.nickname} 반값택배 개수를 넘었어요`
                    : `${g.seller.nickname} 매물 중에 이미 팔린 게 있어요. 장바구니를 확인해주세요`,
                );
                return;
              }
            }
            clear();
            router.push("/checkout/done");
          }}
          className="h-13 w-full rounded-2xl bg-accent font-bold text-white hover:bg-accent-dark disabled:opacity-40"
        >
          {payment === "safe" ? `${won(cart.total)} 결제하기 (테스트)` : `${won(cart.total)} 주문하기 (테스트)`}
        </button>
        )}
      </div>
    </>
  );
}
