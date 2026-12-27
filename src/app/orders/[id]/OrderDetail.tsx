"use client";

import { refreshRefund } from "@/lib/payments/refund-browser";
import { ShippingAddress } from "@/components/ShippingAddress";
import { addressError, shippingRpcError } from "@/lib/shipping-validation";
import { VerifiedBadge } from "@/components/VerifiedBadge";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/Card";
import { PriceRow } from "@/components/PriceRow";
import { useAuth } from "@/components/useAuth";
import { won } from "@/lib/format";
import { TraderReport } from "@/components/TraderReport";
import { DirectPaymentPanel, type OrderBank, type PaymentAction } from "./DirectPaymentPanel";
import { canShipOrder, orderStatusLabel } from "@/lib/order-state";
import { ClaimSection } from "./ClaimSection";
import { ReviewBox } from "./ReviewBox";
import { supabase } from "@/lib/supabase";
import { MetaLine } from "@/components/MetaLine";
import {
  SHIP_METHOD_LABEL,
  STORE_LABEL,
  type Order,
} from "@/lib/types";

const STEPS = ["paid", "accepted", "shipped", "completed"] as const;
const STEP_LABEL = ["주문", "수락", "발송", "구매확정"];

export function OrderDetail({ id }: { id: string }) {
  const user = useAuth();
  const [depositorReasonDetail, setDepositorReasonDetail] = useState("");
  const [depositorReason, setDepositorReason] = useState("");
  const [depositorName, setDepositorName] = useState("");
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [bank, setBank] = useState<OrderBank | null>(null);
  const [bankError, setBankError] = useState(false);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [tracking, setTracking] = useState({ company: "", number: "" });
  const [address, setAddress] = useState("");
  const [confirming, setConfirming] = useState<
    | "accept"
    | "decline"
    | "change"
    | "changeOk"
    | "changeNo"
    | "complete"
    | PaymentAction
    | null
  >(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*), sellers(nickname, user_id, seller_verifications(seller_id))")
      .eq("id", id)
      .maybeSingle<Order>();
    if (error) { setError("주문 조회 실패, 다시 조회"); return; }
    setOrder(data);
    setBankError(false);
    setBank(null);
    if (data?.payment_method === "direct") {
      const { data: b, error: bankFailure } = await supabase.rpc("order_bank", { p_order_id: id });
      setBankError(!!bankFailure);
      setBank(b?.[0] ?? null);
    }
  }, [id]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function run(fn: string, args: Record<string, unknown>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.rpc(fn, { p_order_id: id, ...args });
      if (error) setError(shippingRpcError(error.message) || "처리 실패, 주문 상태 확인 후 재시도");
      if (!error && order?.test_payment_session_id && ((fn === "respond_order" && args.p_accept === false) || fn === "request_pg_refund")) {
        try { await refreshRefund(id); } catch { setError("환불 확인 중, 다시 조회"); }
      }
      await load();
    } catch { setError("연결 실패, 다시 시도"); }
    finally {
      setConfirming(null);
      setBusy(false);
      running.current = false;
    }
  }

  if (user === undefined) return null;
  if (user === null) return <Card>
    <Link href={`/login?next=${encodeURIComponent(`/orders/${id}`)}`} className="inline-flex min-h-11 items-center text-sm underline">로그인 필요</Link>
  </Card>;
  if (order === undefined) return error ? <Card>
    <p role="alert" className="text-sm text-point">{error}</p>
    <button type="button" className="min-h-11 text-sm underline" onClick={() => { setError(""); void load(); }}>다시 조회</button>
  </Card> : <Card><p role="status" className="text-sm">주문 확인 중</p></Card>;
  if (order === null) {
    return (
      <p className="py-16 text-center text-sm text-sub">
        주문을 찾을 수 없습니다
      </p>
    );
  }

  const isSeller = order.sellers.user_id === user.id;
  const changing = order.status === "paid" && order.ship_change_fee !== null;
  const ended =
    order.status === "declined" ||
    order.status === "cancelled" ||
    order.status === "expired" ||
    order.status === "returned";
  // 클레임 중엔 발송 단계에 머문다
  const step = STEPS.indexOf(
    (order.status === "claimed"
      ? "shipped"
      : order.status) as (typeof STEPS)[number],
  );
  const hoursLeft = Math.max(
    0,
    Math.round((new Date(order.accept_by).getTime() - Date.now()) / 3_600_000),
  );

  const CONFIRM = {
    accept: {
      title: "주문을 수락할까요?",
      run: () => run("respond_order", { p_accept: true }),
    },
    decline: {
      title: "재고 없음으로 주문을 취소할까요?",
      run: () => run("respond_order", { p_accept: false }),
    },
    change: {
      title: "일반택배 변경을 요청할까요?",
      run: () => run("request_ship_change", {}),
    },
    changeOk: {
      title: `일반택배로 변경할까요? (+${won(order.ship_change_fee ?? 0)})`,
      run: () => {
        if (addressError(address)) { setError(addressError(address)); setConfirming(null); return; }
        return run("answer_ship_change", {
          p_accept: true,
          p_address: address.trim(),
        });
      },
    },
    changeNo: {
      title: "주문을 취소할까요?",
      run: () => run("answer_ship_change", { p_accept: false, p_address: "" }),
    },
    report: {
      title: "입금 알림을 보낼까요?",
      run: () => run("report_direct_payment", {
        p_depositor_name: depositorName.trim(),
        p_depositor_reason: depositorReason || null,
        p_depositor_reason_detail: depositorReasonDetail.trim() || null,
      }),
    },
    confirm: {
      title: "입금을 확인할까요?",
      run: () => run("confirm_direct_payment", {}),
    },
    cancel: {
      title: "주문을 취소할까요?",
      run: () => run("cancel_direct_order", {}),
    },
    complete: {
      title: "구매확정할까요?",
      run: () => run("complete_order", {}),
    },
  };

  return (
    <div className="pb-4">
      {order.test_payment_session_id && <Card>
        <p className="text-sm text-point">테스트 결제, 실제 청구 없음</p>
        {!isSeller && <Link className="block min-h-11 py-3 text-sm underline" href={`/checkout/payment?session=${order.test_payment_session_id}`}>결제 상태·전체 취소</Link>}
      </Card>}
      {order.pg_refund_pending && <Card>
        <p role="status" className="text-sm font-bold">환불 확인 중</p>
        <button disabled={busy} className="min-h-11 text-sm underline" onClick={async()=>{
          setBusy(true);setError("");
          try {await refreshRefund(id);} catch {setError("환불 확인 중, 다시 조회");}
          finally {await load();setBusy(false);}
        }}>환불 상태 다시 확인</button>
      </Card>}
      {!isSeller && order.test_payment_session_id && !order.pg_refund_pending && ["paid","accepted"].includes(order.status) && <Card>
        <button disabled={busy} className="min-h-11 text-sm underline" onClick={()=>void run("request_pg_refund",{p_kind:"buyer_cancel"})}>이 주문 취소 (테스트)</button>
      </Card>}
      <Card>
        <p className="text-xs text-sub">
          {isSeller ? "판매" : <>{order.sellers.nickname}<VerifiedBadge verified={!!order.sellers.seller_verifications?.seller_id} />에게 구매</>}
        </p>
        <h2 className="mt-1 font-bold text-lg">
          {changing ? "일반택배 변경 요청" : orderStatusLabel(order)}
        </h2>
        {!ended && (
          <div className="mt-4 flex gap-1">
            {(order.payment_method === "direct" ? ["수락", "입금", "발송", "구매확정"] : STEP_LABEL).map((label, i) => (
              <div key={label} className="flex flex-1 flex-col gap-1.5">
                <div
                  className={`h-1.5 rounded-full ${i <= step ? "bg-accent" : "bg-chip"}`}
                />
                <span
                  className={`text-2xs ${i <= step ? "font-bold text-accent" : "text-sub"}`}
                >
                  {label}
                </span>
              </div>
            ))}
          </div>
        )}
        {order.status === "paid" && !changing && (
          <p className="mt-3 text-xs text-sub">수락 기한 {hoursLeft}시간</p>
        )}
      </Card>

      {error && <p role="alert" className="px-4 py-3 text-sm text-point">{error}</p>}
      <TraderReport orderId={order.id} sellerId={isSeller ? undefined : order.seller_id} targetUserId={isSeller ? order.buyer_id : order.sellers.user_id} />
      <DirectPaymentPanel order={order} isSeller={isSeller} bank={bank} bankError={bankError}
        depositorName={depositorName}
        onDepositorName={name => { setDepositorName(name); setDepositorReason(""); setDepositorReasonDetail(""); }}
        depositorReason={depositorReason}
        onDepositorReason={reason => { setDepositorReason(reason); setDepositorReasonDetail(""); }}
        depositorReasonDetail={depositorReasonDetail} onDepositorReasonDetail={setDepositorReasonDetail}
        busy={busy} onAction={setConfirming} onReload={() => void load()} />

      {isSeller && changing && (
        <Card>
          <MetaLine className="text-sm" items={["구매자 응답 대기", `차액 ${won(order.ship_change_fee ?? 0)}`]} />
        </Card>
      )}

      {!isSeller && changing && (
        <Card>
          <p className="mb-3 text-sm">차액 {won(order.ship_change_fee ?? 0)}</p>
          <ShippingAddress onChange={setAddress} showError={!!address} />
          <div className="mt-3 flex gap-2">
            <button
              disabled={!!addressError(address)}
              onClick={() => setConfirming("changeOk")}
              className="h-12 flex-1 rounded bg-accent font-bold text-white disabled:opacity-40"
            >
              변경
            </button>
            <button
              onClick={() => setConfirming("changeNo")}
              className="h-12 flex-1 rounded bg-chip"
            >
              주문 취소
            </button>
          </div>
        </Card>
      )}

      {isSeller && !order.pg_refund_pending && order.status === "paid" && !changing && (
        <Card>
          <h2 className="mb-3 font-bold text-md">주문 확인</h2>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirming("accept")}
              className="h-12 flex-1 rounded bg-accent font-bold text-white"
            >
              수락
            </button>
            <button
              disabled={!!order.pg_refund_pending}
              onClick={() => setConfirming("decline")}
              className="h-12 flex-1 rounded bg-chip"
            >
              재고 없음
            </button>
          </div>
          {order.ship_method === "half" && !order.test_payment_session_id && (
            <button
              onClick={() => setConfirming("change")}
              className="mt-3 w-full text-xs text-sub underline"
            >
              일반택배로 변경 요청
            </button>
          )}
        </Card>
      )}

      {isSeller && !order.pg_refund_pending && canShipOrder(order) && (
        <Card>
          <h2 className="mb-3 font-bold text-md">송장 입력</h2>
          <div className="flex flex-col gap-2">
            <input
              value={tracking.company}
              onChange={(e) =>
                setTracking({ ...tracking, company: e.target.value })
              }
              placeholder={
                order.ship_method === "normal"
                  ? "택배사"
                  : `${STORE_LABEL[order.pickup_chain ?? "gs"]} 반값택배`
              }
              className="h-11 rounded border border-line px-3 text-sm"
            />
            <input
              value={tracking.number}
              onChange={(e) =>
                setTracking({ ...tracking, number: e.target.value })
              }
              placeholder="송장번호"
              inputMode="numeric"
              className="h-11 rounded border border-line px-3 text-sm"
            />
            <button
              disabled={!tracking.company.trim() || !tracking.number.trim()}
              onClick={() =>
                run("ship_order", {
                  p_company: tracking.company.trim(),
                  p_number: tracking.number.trim(),
                })
              }
              className="h-12 rounded bg-accent font-bold text-white disabled:opacity-40"
            >
              발송 완료
            </button>
          </div>
        </Card>
      )}

      {!isSeller && !order.pg_refund_pending && order.status === "shipped" && (
        <Card>
          <button
            onClick={() => setConfirming("complete")}
            className="h-12 w-full rounded bg-accent font-bold text-white"
          >
            구매확정
          </button>
        </Card>
      )}

      {!isSeller && order.status === "completed" && (
        <ReviewBox orderId={order.id} />
      )}

      {!order.pg_refund_pending && <Link href={`/orders/${id}/claim`} className="mx-4 inline-flex min-h-11 items-center text-sm underline">클레임 상세</Link>}
      {!order.pg_refund_pending && <ClaimSection
        order={order}
        isSeller={isSeller}
        userId={user.id}
        onChanged={load}
      />}

      {order.pickup_store && (
        <Card>
          <h2 className="mb-2 font-bold text-md">받을 점포</h2>
          <p className="text-sm">
            {order.pickup_chain && STORE_LABEL[order.pickup_chain]}{" "}
            {order.pickup_store}
          </p>
        </Card>
      )}

      {order.tracking_number && (
        <Card>
          <h2 className="mb-2 font-bold text-md">배송</h2>
          <p className="text-sm">
            {order.tracking_company} {order.tracking_number}
          </p>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-bold text-md">주문 상품</h2>
        <div className="flex flex-col gap-2">
          {order.order_items.map((item) => (
            <Link
              key={item.listing_id}
              href={`/listings/${item.listing_id}`}
              className="flex justify-between text-sm"
            >
              <span>{item.title}</span>
              <span>{won(item.price)}</span>
            </Link>
          ))}
        </div>
        <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
          {order.discount > 0 && (
            <PriceRow
              label="묶음 할인"
              value={`-${won(order.discount)}`}
              tone="text-good"
            />
          )}
          <PriceRow
            label={`배송비 (${SHIP_METHOD_LABEL[order.ship_method]})`}
            value={order.shipping_fee || "무료"}
          />
          {order.buyer_fee > 0 && (
            <PriceRow label="안전결제 수수료" value={order.buyer_fee} />
          )}
          <PriceRow label="결제 금액" value={order.total} strong />
          <p className="text-xs text-sub">
            {order.payment_method === "safe"
              ? "안전결제 (테스트)"
              : "직접 계좌이체"}
          </p>
        </div>
      </Card>

      {(isSeller || order.buyer_id === user.id) && (
        <Card>
          <h2 className="mb-2 font-bold text-md">받는 곳</h2>
          <MetaLine className="text-sm" items={[order.recipient_name, order.recipient_phone]} />
          {order.recipient_address && (
            <p className="mt-1 text-sm">{order.recipient_address}</p>
          )}
        </Card>
      )}

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
          onClick={() => setConfirming(null)}
        >
          <div
            className="w-full max-w-[480px] rounded-t-lg bg-card p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-bold text-base">{CONFIRM[confirming].title}</h2>
            <div className="mt-4 flex gap-2">
              <button
                disabled={busy}
                onClick={() => setConfirming(null)}
                className="h-12 flex-1 rounded bg-chip text-sm"
              >
                취소
              </button>
              <button
                disabled={busy}
                onClick={CONFIRM[confirming].run}
                className="h-12 flex-1 rounded bg-accent text-sm font-bold text-white"
              >
                {busy ? "처리 중" : "확인"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
