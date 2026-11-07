"use client";

import { useEffect, useState } from "react";
import { ShippingAddress } from "@/components/ShippingAddress";
import { nameError, phoneError, addressError, pickupError, normalizePhone } from "@/lib/shipping-validation";
import { TradeAccessGate } from "@/components/TradeAccessGate";
import { Card } from "@/components/Card";
import { useCart } from "@/components/CartProvider";
import { PriceRow } from "@/components/PriceRow";
import { SellerGroupCard } from "@/components/SellerGroupCard";
import { TopBar } from "@/components/TopBar";
import { won } from "@/lib/format";
import { useCartSummary } from "@/components/useCartSummary";
import Link from "next/link";
import { useAuth } from "@/components/useAuth";
import { BUYER_FEE_RATE, type PaymentMethod } from "@/lib/pricing";
import { STORE_LABEL, type StoreChain } from "@/lib/types";

import { useCartOrder } from "@/components/useCartOrder";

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

// 지난번에 받은 편의점·점포를 다음 주문 기본값으로
const PICKUP_KEY = "oshi-pickup";
type SavedPickup = {
  chain?: StoreChain;
  stores: Partial<Record<StoreChain, string>>;
};

export default function CheckoutPage() {
  const { setShip } = useCart();
  // 반값택배면 판매자별로 받을 편의점·점포
  const [pickup, setPickup] = useState<Record<string, string>>({});
  const [chain, setChain] = useState<Record<string, StoreChain>>({});
  const [payment, setPayment] = useState<PaymentMethod>("safe");
  const [recipient, setRecipient] = useState({
    name: "",
    phone: "",
    address: "",
  });
  const [checked, setChecked] = useState({ name: false, phone: false, address: false, pickup: false });
  const [error, setError] = useState("");
  const user = useAuth();
  const order = useCartOrder(user?.id);
  const busy = order.busy;
  const { cart, loading, error: cartError, retry, unavailableIds } = useCartSummary({ payment });
  const [saved, setSaved] = useState<SavedPickup>({ stores: {} });
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PICKUP_KEY);
      if (raw) {
        const value = JSON.parse(raw);
        if (value && typeof value === "object" && value.stores && typeof value.stores === "object") {
          const stores = Object.fromEntries(Object.entries(value.stores).filter(([key, store]) => ["gs", "cu", "seven"].includes(key) && typeof store === "string"));
          setSaved({ stores, chain: ["gs", "cu", "seven"].includes(value.chain) ? value.chain : undefined });
        }
      }
    } catch {}
  }, []);
  type Group = (typeof cart.groups)[number];
  // 받을 편의점: 고른 것 → 지난번 편의점 → 판매자가 켜둔 첫 번째
  const chainOf = (g: Group) => {
    const options = g.seller.storeChains;
    const picked = chain[g.seller.id];
    if (picked && options.includes(picked)) return picked;
    return saved.chain && options.includes(saved.chain)
      ? saved.chain
      : options[0];
  };
  const storeOf = (g: Group) =>
    pickup[g.seller.id] ?? saved.stores[chainOf(g)] ?? "";
  const needsAddress = cart.groups.some((g) => g.shipMethod === "normal");

  const errors = { name: nameError(recipient.name), phone: phoneError(recipient.phone) };
  const pickupInvalid = cart.groups.some((g) => g.shipMethod === "half" &&
    (!chainOf(g) || pickupError(storeOf(g))));

  return (
    <>
      <TopBar title="주문하기" backHref="/cart" />
      <TradeAccessGate purpose="buy" next="/checkout">
      {order.pending ? <Card>
        <h2 className="mb-3 font-bold">주문 결과 확인</h2>
        {(order.error || error) && <p role="alert" className="mb-3 text-sm text-point">{order.error || error}</p>}
        <button type="button" disabled={busy} onClick={() => void order.submit(order.pending!.payload)} className="h-12 w-full rounded bg-accent text-white disabled:opacity-40">같은 주문 다시 확인</button>
        <Link href="/orders" className="mt-2 inline-flex min-h-11 items-center text-sm underline">주문 내역 확인</Link>
      </Card> : cartError ? <Card>
        <p role="alert" className="text-sm text-point">{cartError}</p>
        <button type="button" onClick={retry} className="mt-2 min-h-11 text-sm underline">다시 조회</button>
      </Card> : loading ? <p role="status" className="py-10 text-center text-sm text-sub">불러오는 중</p>
        : cart.groups.length === 0 ? <Card>
          <p className="text-sm">주문 가능한 매물 없음</p>
          <Link href="/cart" className="mt-2 inline-flex min-h-11 items-center text-sm underline">장바구니 보기</Link>
          <Link href="/orders" className="ml-4 inline-flex min-h-11 items-center text-sm underline">주문 내역 확인</Link>
        </Card> : <>
      {unavailableIds.length > 0 && <Card><p className="text-sm text-point">판매가 끝난 매물 {unavailableIds.length}개</p>
        <Link href="/cart" className="inline-flex min-h-11 items-center text-sm underline">장바구니 확인</Link></Card>}
      <fieldset disabled={busy} className="min-w-0 border-0 p-0">
      <Card>
        <h2 className="mb-3 font-bold text-[15px]">받는 곳</h2>
        <div className="flex flex-col gap-2">
          <label htmlFor="recipient-name" className="text-sm">받는 사람</label>
          <input
            id="recipient-name" autoComplete="shipping name" maxLength={50}
            aria-invalid={checked.name && !!errors.name}
            aria-describedby={checked.name && errors.name ? "name-error" : undefined}
            onBlur={() => setChecked((c) => ({ ...c, name: true }))}
            value={recipient.name}
            onChange={(e) =>
              setRecipient({ ...recipient, name: e.target.value })
            }
            placeholder="받는 사람"
            className="h-11 rounded border border-line px-3 text-base"
          />
          {checked.name && errors.name && <p id="name-error" role="alert" className="text-xs text-point">{errors.name}</p>}
          <label htmlFor="recipient-phone" className="text-sm">연락처</label>
          <input
            id="recipient-phone" autoComplete="shipping tel" type="tel" maxLength={20}
            aria-invalid={checked.phone && !!errors.phone}
            aria-describedby={checked.phone && errors.phone ? "phone-error" : undefined}
            onBlur={() => setChecked((c) => ({ ...c, phone: true }))}
            value={recipient.phone}
            onChange={(e) =>
              setRecipient({ ...recipient, phone: e.target.value })
            }
            placeholder="연락처"
            inputMode="tel"
            className="h-11 rounded border border-line px-3 text-base"
          />
          {checked.phone && errors.phone && <p id="phone-error" role="alert" className="text-xs text-point">{errors.phone}</p>}
          <div hidden={!needsAddress}>
            <ShippingAddress showError={checked.address}
              onChange={(address) => setRecipient((r) => ({ ...r, address }))} />
          </div>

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
                      onClick={() => {
                        setChain({ ...chain, [g.seller.id]: c });
                        const rest = { ...pickup };
                        delete rest[g.seller.id];
                        setPickup(rest);
                      }}
                      className={`flex-1 rounded py-2 text-[13px] ${
                        c === chainOf(g)
                          ? "bg-ink font-bold text-white"
                          : "bg-chip"
                      }`}
                    >
                      {STORE_LABEL[c]}
                    </button>
                  ))}
                </div>
                <label htmlFor={`pickup-${g.seller.id}`} className="text-sm">받을 점포</label>
                <input id={`pickup-${g.seller.id}`} maxLength={100}
                  aria-invalid={checked.pickup && !!pickupError(storeOf(g))}
                  aria-describedby={checked.pickup && pickupError(storeOf(g)) ? `pickup-error-${g.seller.id}` : undefined}
                  onBlur={() => setChecked((c) => ({ ...c, pickup: true }))}
                  value={storeOf(g)}
                  onChange={(e) =>
                    setPickup({ ...pickup, [g.seller.id]: e.target.value })
                  }
                  placeholder={`받을 ${STORE_LABEL[chainOf(g)]} 점포`}
                  className="h-11 w-full rounded border border-line px-3 text-base"
                />
                {checked.pickup && pickupError(storeOf(g)) && <p id={`pickup-error-${g.seller.id}`} role="alert" className="text-xs text-point">{pickupError(storeOf(g))}</p>}
              </div>
            )
          }
        />
      ))}

      <Card>
        <h2 className="mb-3 font-bold text-[15px]">결제 방법</h2>
        <div className="flex flex-col gap-2">
          {PAYMENTS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setPayment(p.value)}
              className={`rounded border px-3 py-3 text-left text-sm ${
                p.value === payment
                  ? "border-2 border-accent bg-accent-soft font-bold"
                  : "border-line"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {payment === "direct" && (
          <div className="mt-3 rounded bg-warn-soft p-3 text-xs leading-relaxed text-warn">
            <b>안전거래 보호 대상이 아닙니다.</b> 미발송·상품 불일치 시 환불을
            지원하지 않습니다.
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-1.5">
        <PriceRow label="상품·배송비" value={cart.subtotal} />
        {payment === "safe" && (
          <PriceRow label="안전결제 수수료" value={cart.buyerFee} />
        )}
        <PriceRow label="결제 금액" value={cart.total} strong />
      </Card>

      </fieldset>
      <div className="sticky bottom-0 mt-auto border-t border-line bg-card p-4">
        {(error || order.error) && (
          <p role="alert" className="mb-2 text-center text-xs text-point">{error || order.error}</p>
        )}
        {user === null ? (
          <Link
            href="/login?next=/checkout"
            className="flex h-12 w-full items-center justify-center rounded bg-accent font-bold text-white"
          >
            로그인하고 주문하기
          </Link>
        ) : (
          <button
            disabled={busy || loading || order.loading || !user || cart.groups.length === 0}
            onClick={async () => {
              if (busy) return;
              setChecked({ name: true, phone: true, address: true, pickup: true });
              if (errors.name || errors.phone || (needsAddress && addressError(recipient.address)) || pickupInvalid) {
                setError("배송정보 확인 필요");
                requestAnimationFrame(() => {
                  Array.from(document.querySelectorAll<HTMLElement>('[aria-invalid="true"]'))
                    .find((field) => field.getClientRects().length > 0)?.focus();
                });
                return;
              }
              setError("");
              const groups = cart.groups.map((g) => ({
                p_seller_id: g.seller.id, p_listing_ids: g.lines.map((line) => line.listing.id),
                p_ship_method: g.shipMethod,
                p_name: recipient.name.trim(), p_phone: normalizePhone(recipient.phone.trim()),
                p_address: g.shipMethod === "normal" ? recipient.address.trim() : "",
                p_pickup_chain: g.shipMethod === "half" ? chainOf(g) : null,
                p_pickup_store: g.shipMethod === "half" ? storeOf(g).trim() : null,
              }));
              const success = await order.submit({ payment, groups, pg: payment === "safe" && process.env.NEXT_PUBLIC_TEST_PAYMENTS_ENABLED === "true" });
              if (success) {
                const half = cart.groups.find((g) => g.shipMethod === "half");
                if (half) try {
                  localStorage.setItem(PICKUP_KEY, JSON.stringify({ chain: chainOf(half), stores: { ...saved.stores, [chainOf(half)]: storeOf(half).trim() } }));
                } catch {}
              }
            }}
            className="h-12 w-full rounded bg-accent font-bold text-white hover:bg-accent-dark disabled:opacity-40"
          >
            {payment === "safe"
              ? `${won(cart.total)} 결제하기 (테스트)`
              : `${won(cart.total)} 주문하기 (테스트)`}
          </button>
        )}
      </div>
      </>}
      </TradeAccessGate>
    </>
  );
}
