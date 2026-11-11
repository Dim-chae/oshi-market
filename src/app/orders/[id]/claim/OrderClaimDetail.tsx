"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/Card";
import { useAuth } from "@/components/useAuth";
import { supabase } from "@/lib/supabase";
import { won } from "@/lib/format";
import type { Order } from "@/lib/types";
import { ClaimSection } from "../ClaimSection";

type ClaimOrder = Pick<Order, "id" | "buyer_id" | "status" | "payment_method" | "test_payment_session_id" | "pg_refund_pending" | "total"> & {
  order_items: { title: string; price: number }[];
  sellers: { user_id: string | null; nickname: string };
};

export function OrderClaimDetail({ id }: { id: string }) {
  const user = useAuth();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; order: ClaimOrder | null; error: boolean }>();
  const userId = user?.id;
  const key = `${userId}:${id}:${revision}`;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.from("orders")
          .select("id,buyer_id,status,payment_method,test_payment_session_id,pg_refund_pending,total,order_items(title,price),sellers(user_id,nickname)")
          .eq("id", id).maybeSingle<ClaimOrder>();
        if (active) setResult({ key, order: data, error: !!error });
      } catch { if (active) setResult({ key, order: null, error: true }); }
    })();
    return () => { active = false; };
  }, [userId, id, key]);
  if (user === null) return <Card>
    <Link href={`/login?next=${encodeURIComponent(`/orders/${id}/claim`)}`} className="inline-flex min-h-11 items-center text-sm underline">로그인 필요</Link>
  </Card>;
  if (!user || result?.key !== key) return <p role="status" className="py-10 text-center text-sm text-sub">주문 조회 중</p>;
  if (result.error) return <Card>
    <p role="alert" className="text-sm text-point">주문 조회 실패</p>
    <button type="button" className="min-h-11 text-sm underline" onClick={() => setRevision(n => n + 1)}>다시 조회</button>
  </Card>;
  const order = result.order;
  if (!order || (order.buyer_id !== user.id && order.sellers.user_id !== user.id)) return <Card><p className="text-sm">주문을 찾을 수 없습니다</p></Card>;
  return <>
    <Card>
      {order.order_items.map((item, index) => <p key={index} className="text-sm">{item.title}</p>)}
      <p className="mt-2 text-sm font-bold">주문 금액 {won(order.total)}</p>
      <Link href={`/orders/${id}`} className="inline-flex min-h-11 items-center text-sm underline">주문 상세</Link>
    </Card>
    {order.pg_refund_pending ? <Card><p role="status" className="text-sm">환불 확인 중</p></Card>
      : <ClaimSection order={order} isSeller={order.sellers.user_id === user.id} userId={user.id} onChanged={() => setRevision(n => n + 1)} />}
    <Card><Link href="/support" className="inline-flex min-h-11 items-center text-sm underline">미발송·입금·거래 분쟁 문의</Link></Card>
  </>;
}
