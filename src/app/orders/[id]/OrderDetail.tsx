"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/Card";
import { PriceRow } from "@/components/PriceRow";
import { useAuth } from "@/components/useAuth";
import { won } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { ORDER_STATUS_LABEL, SHIP_METHOD_LABEL, STORE_LABEL, type Order } from "@/lib/types";

const STEPS = ["paid", "accepted", "shipped", "completed"] as const;
const STEP_LABEL = ["주문", "수락", "발송", "구매확정"];

export function OrderDetail({ id }: { id: string }) {
  const user = useAuth();
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [bank, setBank] = useState<{ bank: string; account: string; holder: string } | null>(null);
  const [tracking, setTracking] = useState({ company: "", number: "" });
  const [confirming, setConfirming] = useState<"accept" | "decline" | "complete" | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("orders")
      .select("*, order_items(*), sellers(nickname, user_id)")
      .eq("id", id)
      .maybeSingle<Order>();
    setOrder(data);
    if (data?.payment_method === "direct") {
      const { data: b } = await supabase.rpc("order_bank", { p_order_id: id });
      setBank(b?.[0] ?? null);
    }
  }, [id]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  async function run(fn: string, args: Record<string, unknown>) {
    setError("");
    const { error } = await supabase.rpc(fn, { p_order_id: id, ...args });
    if (error) setError("처리하지 못했어요. 새로고침해서 다시 해주세요");
    setConfirming(null);
    load();
  }

  if (user === undefined || order === undefined) return null;
  if (user === null || order === null) {
    return <p className="py-16 text-center text-sm text-sub">볼 수 없는 주문이에요</p>;
  }

  const isSeller = order.sellers.user_id === user.id;
  const step = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  const hoursLeft = Math.max(0, Math.round((new Date(order.accept_by).getTime() - Date.now()) / 3_600_000));

  const CONFIRM = {
    accept: { title: "보낼게요", body: "수락하면 구매자에게 알리고, 발송 준비로 넘어가요", run: () => run("respond_order", { p_accept: true }) },
    decline: {
      title: "없어요 (주문 취소)",
      body: "구매자에게 환불되고, 이 매물은 숨김으로 바뀌어요. 패널티는 없어요",
      run: () => run("respond_order", { p_accept: false }),
    },
    complete: {
      title: "구매확정할까요?",
      body: "물건을 받아서 확인했다면 눌러주세요. 확정하면 판매자에게 돈이 보내져요",
      run: () => run("complete_order", {}),
    },
  };

  return (
    <div className="pb-4">
      <Card>
        <p className="text-xs text-sub">{isSeller ? "판매" : `${order.sellers.nickname}에게 구매`}</p>
        <h2 className="mt-1 font-display text-xl">{ORDER_STATUS_LABEL[order.status]}</h2>
        {order.status !== "declined" && (
          <div className="mt-4 flex gap-1">
            {STEP_LABEL.map((label, i) => (
              <div key={label} className="flex flex-1 flex-col gap-1.5">
                <div className={`h-1.5 rounded-full ${i <= step ? "bg-accent" : "bg-chip"}`} />
                <span className={`text-[11px] ${i <= step ? "font-bold text-accent" : "text-sub"}`}>{label}</span>
              </div>
            ))}
          </div>
        )}
        {order.status === "paid" && (
          <p className="mt-3 text-xs text-sub">
            {isSeller ? `${hoursLeft}시간 안에 수락해주세요` : `판매자가 ${hoursLeft}시간 안에 수락하면 발송이 시작돼요`}
          </p>
        )}
      </Card>

      {isSeller && order.status === "paid" && (
        <Card>
          <h2 className="mb-1 font-display text-[17px]">아직 갖고 있나요?</h2>
          <p className="mb-3 text-xs text-sub">없어요를 눌러도 패널티는 없어요</p>
          <div className="flex gap-2">
            <button onClick={() => setConfirming("accept")} className="h-12 flex-1 rounded-2xl bg-accent font-bold text-white">
              보낼게요
            </button>
            <button onClick={() => setConfirming("decline")} className="h-12 flex-1 rounded-2xl bg-chip">
              없어요
            </button>
          </div>
        </Card>
      )}

      {isSeller && order.status === "accepted" && (
        <Card>
          <h2 className="mb-3 font-display text-[17px]">송장 입력</h2>
          <div className="flex flex-col gap-2">
            <input
              value={tracking.company}
              onChange={(e) => setTracking({ ...tracking, company: e.target.value })}
              placeholder={
                order.ship_method === "normal" ? "택배사 (예: CJ대한통운)" : `${STORE_LABEL[order.pickup_chain ?? "gs"]} 반값택배`
              }
              className="h-11 rounded-xl border border-line px-3 text-sm"
            />
            <input
              value={tracking.number}
              onChange={(e) => setTracking({ ...tracking, number: e.target.value })}
              placeholder="송장번호"
              inputMode="numeric"
              className="h-11 rounded-xl border border-line px-3 text-sm"
            />
            <button
              disabled={!tracking.company.trim() || !tracking.number.trim()}
              onClick={() => run("ship_order", { p_company: tracking.company.trim(), p_number: tracking.number.trim() })}
              className="h-12 rounded-2xl bg-accent font-bold text-white disabled:opacity-40"
            >
              발송했어요
            </button>
          </div>
        </Card>
      )}

      {!isSeller && order.status === "shipped" && (
        <Card>
          <h2 className="mb-1 font-display text-[17px]">물건 받았나요?</h2>
          <button onClick={() => setConfirming("complete")} className="h-12 w-full rounded-2xl bg-accent font-bold text-white">
            구매확정
          </button>
        </Card>
      )}

      {!isSeller && order.payment_method === "direct" && order.status !== "declined" && (
        <Card>
          <h2 className="mb-2 font-display text-[17px]">입금할 계좌</h2>
          {bank ? (
            <p className="text-sm">
              {bank.bank} {bank.account} ({bank.holder})
            </p>
          ) : (
            <p className="text-sm text-sub">
              {order.status === "paid" ? "판매자가 수락하면 보여드려요" : "판매자가 아직 계좌를 등록하지 않았어요"}
            </p>
          )}
          <p className="mt-2 text-xs text-warn">직접 이체는 안전거래 보호를 받을 수 없어요</p>
        </Card>
      )}

      {order.pickup_store && (
        <Card>
          <h2 className="mb-2 font-display text-[17px]">받을 점포</h2>
          <p className="text-sm">
            {order.pickup_chain && STORE_LABEL[order.pickup_chain]} {order.pickup_store}
          </p>
        </Card>
      )}

      {order.tracking_number && (
        <Card>
          <h2 className="mb-2 font-display text-[17px]">배송</h2>
          <p className="text-sm">
            {order.tracking_company} {order.tracking_number}
          </p>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-display text-[17px]">주문 상품</h2>
        <div className="flex flex-col gap-2">
          {order.order_items.map((item) => (
            <Link key={item.listing_id} href={`/listings/${item.listing_id}`} className="flex justify-between text-sm">
              <span>{item.title}</span>
              <span>{won(item.price)}</span>
            </Link>
          ))}
        </div>
        <div className="mt-3 flex flex-col gap-1.5 border-t border-line pt-3">
          {order.discount > 0 && <PriceRow label="묶음 할인" value={`-${won(order.discount)}`} tone="text-good" />}
          <PriceRow label={`배송비 (${SHIP_METHOD_LABEL[order.ship_method]})`} value={order.shipping_fee || "무료"} />
          {order.buyer_fee > 0 && <PriceRow label="안전결제 수수료" value={order.buyer_fee} />}
          <PriceRow label="결제 금액" value={order.total} strong />
          <p className="text-xs text-sub">{order.payment_method === "safe" ? "안전결제 (테스트)" : "직접 계좌이체"}</p>
        </div>
      </Card>

      {(isSeller || order.buyer_id === user.id) && (
        <Card>
          <h2 className="mb-2 font-display text-[17px]">받는 곳</h2>
          <p className="text-sm">
            {order.recipient_name} · {order.recipient_phone}
          </p>
          <p className="mt-1 text-sm">{order.recipient_address}</p>
        </Card>
      )}

      {error && <p className="mt-3 text-center text-xs text-accent">{error}</p>}

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40" onClick={() => setConfirming(null)}>
          <div className="w-full max-w-[480px] rounded-t-[22px] bg-card p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-display text-lg">{CONFIRM[confirming].title}</h2>
            <p className="mt-1.5 text-sm text-sub">{CONFIRM[confirming].body}</p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setConfirming(null)} className="h-12 flex-1 rounded-2xl bg-chip text-sm">
                취소
              </button>
              <button onClick={CONFIRM[confirming].run} className="h-12 flex-1 rounded-2xl bg-accent text-sm font-bold text-white">
                확인
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
