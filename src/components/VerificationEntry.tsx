"use client";

import Link from "next/link";
import { tradeVerificationEnabled } from "@/lib/trade-eligibility";
import { useTradeEligibility } from "./useTradeEligibility";

export function VerificationEntry() {
  const enabled = tradeVerificationEnabled();
  const { user, loading, eligibility, error } = useTradeEligibility(enabled);
  if (!user) return null;

  const verified = enabled && eligibility?.identityVerified === true;
  const detail = !enabled
    ? "인증 서비스 준비 중"
    : loading
      ? "인증 상태 확인 중"
      : error
        ? "인증 상태 확인 필요"
        : null;

  return (
    <section aria-label="본인인증 안내">
      <Link
        href="/me/verification"
        className="flex min-h-12 items-center justify-between gap-4 rounded border border-line p-4"
      >
        <span className="min-w-0">
          <span className="block text-sm font-bold">
            {verified ? "본인인증 완료" : "본인인증"}
          </span>
          {!verified && (!enabled || (!loading && !error)) && (
            <span className="mt-1 block text-sm leading-6">
              구매, 판매를 하려면 본인인증이 필요합니다.
            </span>
          )}
          {detail && <span className="mt-1 block text-xs text-sub">{detail}</span>}
        </span>
        <span aria-hidden="true" className="shrink-0 text-sub">›</span>
      </Link>
    </section>
  );
}
