"use client";

import { VerifiedBadge } from "@/components/VerifiedBadge";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card } from "@/components/Card";
import { useAuth } from "@/components/useAuth";
import { won } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { ORDER_STATUS_LABEL, type Order } from "@/lib/types";

// 구매 / 판매 주문 목록. 판매 탭은 내가 할 일(수락·발송)이 있는 걸 위로
// 판매자가 할 일: 수락(구매자 답 기다리는 중 빼고)·송장 입력
const needsSeller = (o: Order) =>
  (o.status === "paid" && o.ship_change_fee === null) ||
  o.status === "accepted" ||
  o.status === "claimed";

export function OrderList() {
  const user = useAuth();
  // MY에서 판매내역(?tab=sell) / 구매내역으로 따로 들어온다
  const tab = useSearchParams().get("tab") === "sell" ? "sell" : "buy";
  const [orders, setOrders] = useState<Order[] | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setOrders(null);
      let q = supabase
        .from("orders")
        .select("*, order_items(*), sellers(nickname, user_id, seller_verifications(seller_id))")
        .order("created_at", { ascending: false });
      if (tab === "buy") q = q.eq("buyer_id", user.id);
      else {
        const { data: s } = await supabase
          .from("sellers")
          .select("id")
          .eq("user_id", user.id)
          .single();
        q = q.eq("seller_id", s?.id ?? "");
      }
      const { data } = await q.returns<Order[]>();
      const rows = data ?? [];
      if (tab === "sell") {
        const todo = (o: Order) => (needsSeller(o) ? 0 : 1);
        rows.sort((a, b) => todo(a) - todo(b));
      }
      setOrders(rows);
    })();
  }, [user, tab]);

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
      <Card>
        {orders === null ? (
          <p className="py-6 text-center text-sm text-sub">불러오는 중</p>
        ) : orders.length === 0 ? (
          <p className="py-6 text-center text-sm text-sub">주문 내역 없음</p>
        ) : (
          orders.map((o) => {
            const needsMe =
              tab === "sell"
                ? needsSeller(o)
                : o.status === "shipped" ||
                  o.status === "claimed" ||
                  o.ship_change_fee !== null;
            return (
              <Link
                key={o.id}
                href={`/orders/${o.id}`}
                className="flex items-center gap-3 border-b border-chip py-3 last:border-b-0"
              >
                <div className="flex min-w-0 grow flex-col gap-0.5">
                  <span className="truncate text-sm">
                    {o.order_items[0]?.title}
                    {o.order_items.length > 1 &&
                      ` 외 ${o.order_items.length - 1}개`}
                  </span>
                  <span
                    className={`text-xs ${needsMe ? "font-bold text-point" : "text-sub"}`}
                  >
                    {o.status === "paid" && o.ship_change_fee !== null
                      ? "일반택배 변경 요청"
                      : ORDER_STATUS_LABEL[o.status]}
                    {tab === "buy" && <> · {o.sellers.nickname}<VerifiedBadge verified={!!o.sellers.seller_verifications?.seller_id} /></>}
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
