"use client";

import { VerifiedBadge } from "@/components/VerifiedBadge";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card } from "@/components/Card";
import { useAuth } from "@/components/useAuth";
import { won } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { type Order } from "@/lib/types";
import { needsSellerOrder, needsBuyerOrder, orderStatusLabel } from "@/lib/order-state";

// 판매 탭은 수락·입금 확인·발송 등 판매자가 처리할 주문을 먼저 표시한다.

export function OrderList() {
  const user = useAuth();
  // MY에서 판매내역(?tab=sell) / 구매내역으로 따로 들어온다
  const tab = useSearchParams().get("tab") === "sell" ? "sell" : "buy";
  const [view, setView] = useState<"active" | "completed" | "closed">("active");
  const groupOf = (order: Order) => order.pg_refund_pending ? "active" : order.status === "completed" ? "completed" : ["expired", "cancelled", "declined", "returned"].includes(order.status) ? "closed" : "active";
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      try {
        setOrders(null);
        setLoadError(false);
        let q = supabase
          .from("orders")
          .select("*, order_items(*), sellers(nickname, user_id, seller_verifications(seller_id))")
          .order("created_at", { ascending: false });
        if (tab === "buy") q = q.eq("buyer_id", user.id);
        else {
          const { data: s, error: sellerError } = await supabase
            .from("sellers")
            .select("id")
            .eq("user_id", user.id)
            .single();
          if (sellerError || !s) throw Error("seller lookup failed");
          q = q.eq("seller_id", s.id);
        }
        const { data, error } = await q.returns<Order[]>();
        if (error || !data) throw Error("orders lookup failed");
        const rows = data;
        if (tab === "sell") {
          const todo = (o: Order) => (needsSellerOrder(o) ? 0 : 1);
          rows.sort((a, b) => todo(a) - todo(b));
        }
        if (active) setOrders(rows);
      } catch { if (active) setLoadError(true); }
    })();
    return () => { active = false; };
  }, [user, tab, attempt]);

  if (user === undefined) return null;
  if (user === null) {
    return (
      <Card className="text-center">
        <Link
          href="/login?next=/orders"
          className="inline-block rounded bg-accent px-6 py-3 font-bold text-white"
        >
          로그인하기
        </Link>
      </Card>
    );
  }

  return (
    <div className="flex grow flex-col bg-card">
      <header className="flex h-14 items-center gap-3 border-b border-line bg-card px-4 md:px-0">
        <Link href="/me" aria-label="뒤로" className="text-2xl leading-none">
          ‹
        </Link>
        <h1 className="text-base font-bold">
          {tab === "sell" ? "판매내역" : "구매내역"}
        </h1>
      </header>
      <div role="group" aria-label="주문 상태" className="mx-4 mt-4 flex rounded bg-chip p-1 md:mx-0">
        {([{key:"active",label:"진행 중"},{key:"completed",label:"완료"},{key:"closed",label:"취소·만료"}] as const).map(item => <button key={item.key} type="button" aria-pressed={view === item.key} onClick={()=>setView(item.key)} className={`min-h-11 flex-1 rounded text-sm ${view === item.key ? "bg-ink text-white" : "text-sub"}`}>{item.label}{orders && <span className="ml-1 tabular-nums">{orders.filter(order=>groupOf(order)===item.key).length}</span>}</button>)}
      </div>
      <Card>
        {loadError ? <div className="py-8 text-center">
          <p role="alert" className="text-sm text-point">주문 내역 조회 실패</p>
          <button type="button" className="mt-3 min-h-11 px-4 text-sm underline" onClick={() => setAttempt(value => value + 1)}>다시 조회</button>
        </div> : orders === null ? (
          <p className="py-6 text-center text-sm text-sub">불러오는 중</p>
        ) : orders.filter(order=>groupOf(order)===view).length === 0 ? (
          <p className="py-6 text-center text-sm text-sub">{view === "active" ? "진행 중인 주문 없음" : view === "completed" ? "완료된 주문 없음" : "취소·만료 내역 없음"}</p>
        ) : (
          orders.filter(order=>groupOf(order)===view).map((o) => {
            const needsMe =
              tab === "sell"
                ? needsSellerOrder(o)
                : needsBuyerOrder(o);
            return (
              <Link
                key={o.id}
                href={`/orders/${o.id}`}
                className={`flex items-center gap-3 border-b border-chip py-3 last:border-b-0 ${view === "closed" ? "text-sub" : ""}`}
              >
                <div className="flex min-w-0 grow flex-col gap-0.5">
                  <span className="truncate text-sm">
                    {o.order_items[0]?.title}
                    {o.order_items.length > 1 &&
                      ` 외 ${o.order_items.length - 1}개`}
                  </span>
                  <span className="flex flex-wrap gap-x-2 text-xs">
                  <span className={needsMe ? "font-bold text-point" : "text-sub"}>
                    {o.pg_refund_pending ? "환불 처리 중" : o.status === "expired" ? "기한 만료" : o.status === "paid" && o.ship_change_fee !== null
                      ? "일반택배 변경 요청"
                      : orderStatusLabel(o)}
                  </span>
                    {tab === "buy" && <span className="text-sub">{o.sellers.nickname}<VerifiedBadge verified={!!o.sellers.seller_verifications?.seller_id} /></span>}
                  </span>
                </div>
                <span className="shrink-0 text-sm font-bold">
                  {won(o.total)}
                </span>
              </Link>
            );
          })
        )}
      </Card>
    </div>
  );
}
