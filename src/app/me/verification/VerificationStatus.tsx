"use client";

import Link from "next/link";
import { tradeVerificationEnabled } from "@/lib/trade-eligibility";
import { Card } from "@/components/Card";
import { useTradeEligibility } from "@/components/useTradeEligibility";

export function VerificationStatus({ next = "/me" }: { next?: string }) {
  const enabled = tradeVerificationEnabled();
  const { user, loading, eligibility, error, retry } = useTradeEligibility(enabled);
  if (!enabled) return <Card><h2 className="mb-3 text-base font-bold">인증 서비스 준비 중</h2><p className="text-sm leading-6">현재 신규 인증 진행 불가 · 서비스 연동 후 이용 가능</p></Card>;
  if (loading) return <Card><p role="status" className="text-sm">인증 상태 확인 중</p></Card>;
  const currentPath = `/me/verification${next !== "/me" ? `?next=${encodeURIComponent(next)}` : ""}`;
  if (!user) return <Card><Link href={`/login?next=${encodeURIComponent(currentPath)}`} className="inline-flex min-h-11 items-center text-sm underline">로그인 필요</Link></Card>;
  if (error) return <Card><p role="alert" className="text-sm text-point">인증 상태 조회 실패</p><button type="button" onClick={retry} className="min-h-11 text-sm underline">다시 조회</button></Card>;
  return <>
    <Card>
      <dl className="space-y-4 text-sm">
        <div className="flex justify-between gap-4"><dt>본인인증</dt><dd className="font-bold">{eligibility?.identityVerified ? "완료" : "미완료"}</dd></div>
        <div className="flex justify-between gap-4"><dt>본인 명의 계좌 검증</dt><dd className="font-bold">{eligibility?.bankVerified ? "완료" : "미완료"}</dd></div>
      </dl>
      <p className="mt-5 border-t border-line pt-4 text-sm leading-6">구매: 본인인증 필요<br />판매: 본인인증·본인 명의 계좌 검증 필요</p>
    </Card>
    {(!eligibility?.identityVerified || !eligibility.bankVerified) && <Card>
      <h2 className="mb-3 text-base font-bold">인증 서비스 준비 중</h2>
      <p className="text-sm leading-6">현재 신규 인증 진행 불가 · 서비스 연동 후 이용 가능</p>
      <p className="mt-3 text-sm leading-6">카카오 로그인·계좌 입력·운영자 인증 표시는 본인·계좌 검증과 별개</p>
    </Card>}
    <Card><Link href={next} className="inline-flex min-h-11 items-center text-sm underline">{next === "/me" ? "MY로 이동" : "돌아가기"}</Link></Card>
  </>;
}
