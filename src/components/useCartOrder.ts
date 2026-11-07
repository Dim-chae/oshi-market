"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { shippingRpcError } from "@/lib/shipping-validation";
import { paymentRequest } from "@/lib/payments/browser";
import { CHECKOUT_REQUEST_KEY, checkoutRequestId, readCheckoutRequest, type CheckoutPayload, type RecoverableCheckout } from "@/lib/checkout-request";
import { useCart } from "./CartProvider";

function storage(): Storage | null {
  try { return sessionStorage; } catch { return null; }
}

export function useCartOrder(buyerId: string | undefined) {
  const router = useRouter();
  const { removeMany } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<RecoverableCheckout | null>(null);
  const [loadedBuyer, setLoadedBuyer] = useState<string>();
  const running = useRef(false);
  useEffect(() => {
    setPending(buyerId ? readCheckoutRequest(buyerId, storage()) : null);
    setLoadedBuyer(buyerId);
    setError("");
  }, [buyerId]);

  function forget() {
    try { storage()?.removeItem(CHECKOUT_REQUEST_KEY); } catch {}
    setPending(null);
  }

  async function submit(payload: CheckoutPayload) {
    if (running.current || !buyerId || loadedBuyer !== buyerId) return false;
    running.current = true;
    setBusy(true); setError("");
    const request = checkoutRequestId(buyerId, payload, pending?.request ?? null, storage());
    try {
      if (payload.pg) {
        const result = await paymentRequest({ action: "begin", requestId: request.id, groups: payload.groups });
        try { storage()?.setItem("oshi-payment-session", result.id); } catch {}
        router.push(`/checkout/payment?session=${result.id}`);
        return true;
      }
      const { data, error: failure } = await supabase.rpc("place_cart_order", {
        p_request_id: request.id, p_groups: payload.groups, p_payment_method: payload.payment,
      });
      if (failure) {
        // A PostgreSQL rejection rolls back this entire RPC. Transport failures are ambiguous.
        if (/^(P0001|22|23)/.test(failure.code) || failure.code === "PGRST202") forget();
        else setPending({ request, payload });
        setError(shippingRpcError(failure.message) || (failure.code === "PGRST202" ? "주문 기능 점검 중"
          : failure.message.includes("own") ? "내 매물은 구매할 수 없습니다"
          : failure.message.includes("listing") ? "판매가 끝난 매물이 있습니다 · 장바구니 확인"
          : "주문 결과 확인 필요 · 같은 주문으로 다시 시도"));
        return false;
      }
      if (!Array.isArray(data) || data.length !== payload.groups.length || data.some((id) => typeof id !== "string" || !id)) {
        setPending({ request, payload });
        setError("주문 결과 확인 필요 · 같은 주문으로 다시 시도"); return false;
      }
      removeMany(payload.groups.flatMap((group) => group.p_listing_ids));
      forget();
      router.push("/checkout/done");
      return true;
    } catch {
      setPending({ request, payload });
      setError("주문 연결 실패 · 같은 주문으로 다시 시도");
      return false;
    } finally {
      running.current = false; setBusy(false);
    }
  }
  return { busy, error, pending: loadedBuyer === buyerId ? pending : null, loading: !!buyerId && loadedBuyer !== buyerId, submit };
}
