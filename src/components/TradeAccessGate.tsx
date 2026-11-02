"use client";

import Link from "next/link";
import { Card } from "./Card";
import { useTradeEligibility } from "./useTradeEligibility";
import { tradeAllowed, tradeVerificationEnabled } from "@/lib/trade-eligibility";

export function TradeAccessGate({ purpose, next, children }: {
  purpose: "buy" | "sell"; next: string; children: React.ReactNode;
}) {
  const enabled = tradeVerificationEnabled();
  const { user, loading, eligibility, error, retry } = useTradeEligibility(enabled);
  if (!enabled) return children;
  if (loading) return <Card><p role="status" className="text-sm">거래 자격 확인 중</p></Card>;
  if (!user) return <Card><Link href={`/login?next=${encodeURIComponent(next)}`} className="inline-flex min-h-11 items-center text-sm underline">로그인 필요</Link></Card>;
  if (error) return <Card><p role="alert" className="text-sm text-point">인증 상태 조회 실패</p>
    <button type="button" onClick={retry} className="mt-2 min-h-11 text-sm underline">다시 조회</button></Card>;
  if (tradeAllowed(eligibility, purpose)) return children;
  return <Card>
    <h2 className="mb-3 text-base font-bold">{eligibility?.identityVerified ? "본인 명의 계좌 검증 필요" : "본인인증 필요"}</h2>
    <p className="mb-4 text-sm leading-6">{purpose === "buy" ? "첫 구매 전 본인인증 · 구매·판매 공통 사용" : "판매 전 본인인증·본인 명의 계좌 검증"}</p>
    <Link href={`/me/verification?next=${encodeURIComponent(next)}`} className="flex min-h-12 items-center justify-center rounded bg-accent px-4 text-sm font-bold text-white">인증 상태 확인</Link>
  </Card>;
}
