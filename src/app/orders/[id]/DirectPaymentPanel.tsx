"use client";

import { DEPOSITOR_REASONS } from "@/lib/depositor";
import { DirectTradeNotice } from "@/components/DirectTradeNotice";
import { useState } from "react";
import { PriceRow } from "@/components/PriceRow";
import { Card } from "@/components/Card";
import type { Order } from "@/lib/types";

export type PaymentAction = "report" | "confirm" | "cancel";
export type OrderBank = { bank: string; account: string; holder: string };

export function DirectPaymentPanel({ order, isSeller, bank, bankError, busy, onAction, onReload, depositorName, onDepositorName, depositorReason, onDepositorReason, depositorReasonDetail, onDepositorReasonDetail }: {
  depositorReasonDetail: string;
  onDepositorReasonDetail: (detail: string) => void;
  depositorReason: string;
  onDepositorReason: (reason: string) => void;
  depositorName: string;
  onDepositorName: (name: string) => void;
  order: Order;
  isSeller: boolean;
  bank: OrderBank | null;
  bankError: boolean;
  busy: boolean;
  onAction: (action: PaymentAction) => void;
  onReload: () => void;
}) {
  const [copyResult, setCopyResult] = useState("");
  if (order.payment_method !== "direct" || ["declined", "cancelled", "expired", "returned"].includes(order.status)) return null;
  const accepted = order.status === "accepted";
  const awaiting = accepted && order.direct_payment_status === "awaiting_payment";
  const reported = accepted && order.direct_payment_status === "payment_reported";
  const mismatch = depositorName.trim() !== order.recipient_name.trim();
  const reasons: Record<string, string> = DEPOSITOR_REASONS;
  const cancellable = order.status === "paid" || awaiting;

  return <Card>
    <section aria-label="직접 이체 진행" className="flex flex-col gap-3">
      <h2 className="font-bold text-[15px]">직접 계좌이체</h2>
      <DirectTradeNotice />
      {order.status === "paid" && <p className="text-sm text-sub">판매자 수락 후 입금 단계 진행</p>}
      {awaiting && <>
        <PriceRow label="입금 예정 금액" value={order.total} />
        {order.direct_payment_due_at && <p className="text-xs text-sub">
          입금 기한 {new Date(order.direct_payment_due_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
        </p>}
        {isSeller ? <p className="text-sm">구매자 입금 알림 대기</p> : <>
          <label className="text-sm">실제 입금자명
            <input value={depositorName} maxLength={40} onChange={e => onDepositorName(e.target.value)} className="mt-2 h-12 w-full rounded border border-line px-3" />
          </label>
          {depositorName.trim() && mismatch && <label className="text-sm">다른 이름 입금 사유
            <select value={depositorReason} onChange={e => onDepositorReason(e.target.value)} className="mt-2 h-12 w-full rounded border border-line bg-card px-3">
              <option value="">사유 선택</option>
              {Object.entries(reasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>}
          {mismatch && depositorReason === "other" && <label className="text-sm">입금 사유
            <input value={depositorReasonDetail} maxLength={100} onChange={e => onDepositorReasonDetail(e.target.value)} className="mt-2 h-12 w-full rounded border border-line px-3" />
          </label>}
          <button type="button" disabled={busy || !depositorName.trim() || (mismatch && (!depositorReason || (depositorReason === "other" && !depositorReasonDetail.trim())))}
            onClick={() => onAction("report")} className="h-12 rounded bg-accent text-sm font-bold text-white disabled:opacity-40">
            입금했어요
          </button>
        </>}
      </>}
      {(reported || order.direct_payment_status === "confirmed") && <div className="space-y-2 rounded border border-line p-4">
        <p className="text-xs text-sub">구매자가 알려준 입금자명</p>
        <p className="break-all text-2xl font-bold" aria-label="구매자가 알려준 입금자명">{order.depositor_name ?? "기존 주문 · 기록 없음"}</p>
        <p className="text-sm">주문자: {order.recipient_name}</p>
        {order.depositor_name && order.depositor_name.trim() !== order.recipient_name.trim() &&
          <p className="text-sm font-bold">다른 이름으로 입금 예정 (사유: {order.depositor_reason === "other" ? `기타 · ${order.depositor_reason_detail ?? "기록 없음"}` : reasons[order.depositor_reason ?? ""] ?? "기존 주문 · 기록 없음"})</p>}
      </div>}
      {reported && <>
        <p className="text-sm">{isSeller ? "구매자 입금 알림 접수 · 실제 입금 확인 전" : "판매자 입금 확인 대기"}</p>
        {isSeller && <button type="button" disabled={busy} onClick={() => onAction("confirm")}
          className="h-12 rounded bg-accent text-sm font-bold text-white disabled:opacity-40">입금 확인</button>}
      </>}
      {order.direct_payment_status === "confirmed" && <p className="text-sm">입금 확인 완료</p>}
      {order.direct_payment_status === "legacy_unverified" && <p className="text-xs text-sub">입금 확인 이력 없는 기존 테스트 주문</p>}
      {!isSeller && (awaiting || reported) && <div className="border-t border-line pt-3">
        <h3 className="mb-2 text-sm font-bold">입금 계좌</h3>
        {bankError ? <div role="alert" className="text-sm text-point">
          계좌 조회 실패 <button type="button" onClick={onReload} className="min-h-11 px-2 underline">다시 조회</button>
        </div> : bank ? <>
          <p className="break-all text-sm">{bank.bank} {bank.account} ({bank.holder})</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="min-h-11 flex-1 rounded bg-chip text-sm" onClick={async () => {
              try { await navigator.clipboard.writeText(bank.account.replace(/\D/g, "")); setCopyResult("계좌 복사 완료"); }
              catch { setCopyResult("계좌 복사 실패"); }
            }}>계좌 복사</button>
            <a href="https://thecheat.co.kr" target="_blank" rel="noreferrer"
              className="flex min-h-11 flex-1 items-center justify-center rounded bg-chip text-sm">더치트에서 조회 ›</a>
          </div>
          {copyResult && <p role="status" className="mt-2 text-xs">{copyResult}</p>}
        </> : <p className="text-xs text-sub">계좌 미등록 · 판매자 문의</p>}
      </div>}
      {cancellable && <button type="button" disabled={busy} onClick={() => onAction("cancel")}
        className="min-h-11 text-sm text-sub underline disabled:opacity-40">주문 취소</button>}
      <p className="text-xs text-sub">안전거래 보호 대상 아님</p>
    </section>
  </Card>;
}
