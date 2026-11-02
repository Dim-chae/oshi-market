"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ShippingAddress } from "@/components/ShippingAddress";
import { nameError, phoneError, addressError, pickupError, normalizePhone, shippingRpcError } from "@/lib/shipping-validation";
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
import { supabase } from "@/lib/supabase";
import { BUYER_FEE_RATE, type PaymentMethod } from "@/lib/pricing";
import { STORE_LABEL, type StoreChain } from "@/lib/types";

import { paymentRequest } from "@/lib/payments/browser";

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
  const { clear } = useCart();
  const router = useRouter();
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
  const paymentRequestId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const user = useAuth();
  const { cart, loading } = useCartSummary({ payment });
  const [saved, setSaved] = useState<SavedPickup>({ stores: {} });
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PICKUP_KEY);
      if (raw) setSaved(JSON.parse(raw));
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

      <div className="sticky bottom-0 mt-auto border-t border-line bg-card p-4">
        {error && (
          <p role="alert" className="mb-2 text-center text-xs text-point">{error}</p>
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
            disabled={busy || loading || !user || cart.groups.length === 0}
            onClick={async () => {
              setChecked({ name: true, phone: true, address: true, pickup: true });
              if (errors.name || errors.phone || (needsAddress && addressError(recipient.address)) || pickupInvalid) {
                setError("배송정보 확인 필요");
                requestAnimationFrame(() => {
                  Array.from(document.querySelectorAll<HTMLElement>('[aria-invalid="true"]'))
                    .find((field) => field.getClientRects().length > 0)?.focus();
                });
                return;
              }
              setBusy(true);
              setError("");
              let submitted = false;
              try {
                if (payment === "safe" && process.env.NEXT_PUBLIC_TEST_PAYMENTS_ENABLED === "true") {
                  paymentRequestId.current ??= sessionStorage.getItem("oshi-payment-request") ?? crypto.randomUUID();
                  sessionStorage.setItem("oshi-payment-request", paymentRequestId.current);
                  const result = await paymentRequest({action:"begin",requestId:paymentRequestId.current,
                    groups:cart.groups.map((g) => ({p_seller_id:g.seller.id,
                      p_listing_ids:g.lines.map((l) => l.listing.id),p_ship_method:g.shipMethod,
                      p_name:recipient.name.trim(),p_phone:normalizePhone(recipient.phone.trim()),
                      p_address:g.shipMethod === "normal" ? recipient.address.trim() : "",
                      p_pickup_chain:g.shipMethod === "half" ? chainOf(g) : null,
                      p_pickup_store:g.shipMethod === "half" ? storeOf(g).trim() : null}))});
                  sessionStorage.setItem("oshi-payment-session",result.id);
                  router.push(`/checkout/payment?session=${result.id}`);
                  submitted = true;
                  return;
                }
                // 판매자마다 주문 하나
                for (const g of cart.groups) {
                  const { error } = await supabase.rpc("place_order", {
                    p_seller_id: g.seller.id,
                    p_listing_ids: g.lines.map((l) => l.listing.id),
                    p_ship_method: g.shipMethod,
                    p_payment_method: payment,
                    p_name: recipient.name.trim(),
                    p_phone: normalizePhone(recipient.phone.trim()),
                    p_address:
                      g.shipMethod === "normal" ? recipient.address.trim() : "",
                    p_pickup_chain: g.shipMethod === "half" ? chainOf(g) : null,
                    p_pickup_store:
                      g.shipMethod === "half" ? storeOf(g).trim() : null,
                  });
                  if (error) {
                    setError(
                      shippingRpcError(error.message) || (error.message.includes("own")
                        ? `${g.seller.nickname}: 내 매물은 구매할 수 없습니다`
                        : error.message.includes("listing")
                          ? `${g.seller.nickname}: 판매가 끝난 매물이 있습니다`
                          : "주문 실패 · 다시 시도"),
                    );
                    return;
                  }
                }
                const half = cart.groups.find((g) => g.shipMethod === "half");
                if (half) {
                  try {
                    const next = {
                      chain: chainOf(half),
                      stores: {
                        ...saved.stores,
                        [chainOf(half)]: storeOf(half).trim(),
                      },
                    };
                    localStorage.setItem(PICKUP_KEY, JSON.stringify(next));
                  } catch {}
                }
                clear();
                router.push("/checkout/done");
                submitted = true;
              } catch {
                setError("주문 연결 실패 · 다시 시도");
              } finally {
                if (!submitted) setBusy(false);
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
      </TradeAccessGate>
    </>
  );
}
