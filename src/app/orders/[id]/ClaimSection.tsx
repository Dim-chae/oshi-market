"use client";

import { displayPhotoUrl } from "@/lib/dev-supabase";
import { refreshRefund } from "@/lib/payments/refund-browser";

import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/Card";
import { won } from "@/lib/format";
import { uploadListingPhotos } from "@/lib/photos";
import { supabase } from "@/lib/supabase";
import type { Order } from "@/lib/types";
import Link from "next/link";

type Claim = {
  reason: "grade" | "missing" | "damaged" | "other";
  detail: string;
  photos: string[];
  status:
    | "open"
    | "refund_offered"
    | "return_requested"
    | "returning"
    | "disputed"
    | "resolved"
    | "withdrawn"
    | "refund_pending"
    | "refund_reported";
  refund_amount: number | null;
  return_tracking: string | null;
  direct_refund_kind: "partial" | "return" | null;
  refund_reported_at: string | null;
  refund_received_at: string | null;
};

const REASONS: { value: Claim["reason"]; label: string }[] = [
  { value: "grade", label: "등급 다름" },
  { value: "missing", label: "구성품 누락" },
  { value: "damaged", label: "파손" },
  { value: "other", label: "기타" },
];

const STATUS_LABEL: Record<Claim["status"], string> = {
  open: "판매자 답변 대기",
  refund_offered: "부분환불 제안",
  return_requested: "반품 요청",
  returning: "반품 배송 중",
  disputed: "운영자 확인 중",
  resolved: "처리 완료",
  withdrawn: "클레임 취소",
  refund_pending: "환불 송금 대기",
  refund_reported: "환불 수령 확인 대기",
};

const MAX_PHOTOS = 4;

// 배송 중이면 구매자가 신고, 신고가 있으면 양쪽이 단계별로 답한다
export function ClaimSection({
  order,
  isSeller,
  userId,
  onChanged,
}: {
  order: Pick<Order, "id" | "status" | "test_payment_session_id" | "payment_method">;
  isSeller: boolean;
  userId: string;
  onChanged: () => void;
}) {
  const [claim, setClaim] = useState<Claim | null | undefined>(undefined);
  const [filing, setFiling] = useState(false);
  const [reason, setReason] = useState<Claim["reason"]>("grade");
  const [detail, setDetail] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [amount, setAmount] = useState("");
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("claims")
        .select("reason, detail, photos, status, refund_amount, return_tracking, direct_refund_kind, refund_reported_at, refund_received_at")
        .eq("order_id", order.id)
        .maybeSingle<Claim>();
      if (error) { setLoadError(true); return; }
      setClaim(data); setLoadError(false);
    } catch { setLoadError(true); }
  }, [order.id]);

  useEffect(() => {
    load();
  }, [load, order.status]);

  async function run(fn: string, args: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.rpc(fn, { p_order_id: order.id, ...args });
      if (error) { setError("처리 실패"); return; }
      if (order.test_payment_session_id && ((fn === "answer_refund" && args.p_accept === true) || fn === "confirm_return")) {
        try {await refreshRefund(order.id);} catch {setError("환불 확인 중 · 다시 조회");}
      }
      setFiling(false);
      await load();
      onChanged();
    } catch { setError("연결 실패 · 다시 시도"); }
    finally { setBusy(false); }
  }

  async function file() {
    setBusy(true);
    setError("");
    let photos: string[];
    try {
      photos = await uploadListingPhotos(userId, files);
    } catch {
      setBusy(false);
      setError("사진 업로드 실패");
      return;
    }
    setBusy(false);
    await run("file_claim", {
      p_reason: reason,
      p_detail: detail,
      p_photos: photos,
    });
  }

  if (loadError) return <Card>
    <p role="alert" className="text-sm text-point">클레임 조회 실패</p>
    <button type="button" onClick={() => void load()} className="min-h-11 text-sm underline">클레임 다시 조회</button>
  </Card>;
  if (claim === undefined) return <p role="status" className="py-4 text-center text-sm text-sub">클레임 조회 중</p>;

  // 아직 신고 없음: 배송 중일 때 구매자에게만 신고 버튼
  if (!claim || claim.status === "withdrawn") {
    if (isSeller || order.status !== "shipped") return null;
    if (!filing)
      return (
        <button
          onClick={() => setFiling(true)}
          className="mx-auto mt-3 block text-xs text-sub underline"
        >
          클레임 접수
        </button>
      );
    return (
      <Card>
        <h2 className="mb-3 text-[15px] font-bold">클레임 접수</h2>
        <div className="flex gap-1.5">
          {REASONS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setReason(r.value)}
              className={`flex-1 rounded py-2 text-[13px] ${
                r.value === reason
                  ? "bg-accent font-bold text-white"
                  : "bg-chip"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <textarea
          aria-label="클레임 내용"
          maxLength={2000}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          rows={3}
          placeholder="내용"
          className="mt-2 w-full rounded border border-line px-3 py-2 text-sm"
        />
        <div className="mt-2 flex gap-2">
          {files.map((f, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setFiles(files.filter((x) => x !== f))}
              aria-label="사진 빼기"
              className="size-16 overflow-hidden rounded"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={URL.createObjectURL(f)}
                alt=""
                className="size-full object-cover"
              />
            </button>
          ))}
          {files.length < MAX_PHOTOS && (
            <label className="flex size-16 cursor-pointer items-center justify-center rounded border border-line text-xs text-sub">
              사진 {files.length}/{MAX_PHOTOS}
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  setFiles(
                    [...files, ...(e.target.files ?? [])].slice(0, MAX_PHOTOS),
                  );
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => setFiling(false)}
            className="h-11 flex-1 rounded bg-chip text-sm"
          >
            취소
          </button>
          <button
            disabled={busy || !detail.trim() || files.length === 0}
            onClick={file}
            className="h-11 flex-1 rounded bg-accent text-sm font-bold text-white disabled:opacity-40"
          >
            접수
          </button>
        </div>
        {error && (
          <p className="mt-2 text-center text-xs text-point">{error}</p>
        )}
      </Card>
    );
  }

  const open = order.status === "claimed";
  return (
    <Card>
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-[15px] font-bold">클레임</h2>
        <span className="text-xs font-bold text-point">
          {STATUS_LABEL[claim.status]}
        </span>
      </div>
      <p className="text-[13px] text-sub">
        {REASONS.find((r) => r.value === claim.reason)?.label}
      </p>
      <p className="mt-1 text-sm whitespace-pre-line">{claim.detail}</p>
      <div className="mt-2 flex gap-2">
        {claim.photos.map((src) => (
          <a
            key={src}
            href={src}
            target="_blank"
            rel="noreferrer"
            className="size-16 overflow-hidden rounded"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={displayPhotoUrl(src)}
              alt="클레임 사진"
              className="size-full object-cover"
            />
          </a>
        ))}
      </div>
      {claim.refund_amount !== null && (
        <p className="mt-2 text-sm">{claim.direct_refund_kind === "return" ? "환불" : "부분환불"} {won(claim.refund_amount)}</p>
      )}
      {claim.return_tracking && (
        <p className="mt-1 text-sm">반송 {claim.return_tracking}</p>
      )}

      {open &&
        isSeller &&
        (claim.status === "open" || claim.status === "disputed") && (
          <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
            <div className="flex gap-2">
              <input
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
                placeholder="환불 금액"
                className="h-11 w-0 grow rounded border border-line px-3 text-sm"
              />
              <button
                disabled={busy || !Number(amount)}
                onClick={() =>
                  run("respond_claim", {
                    p_action: "refund",
                    p_amount: Number(amount),
                  })
                }
                className="h-11 rounded bg-accent px-4 text-sm font-bold text-white disabled:opacity-40"
              >
                부분환불 제안
              </button>
            </div>
            <div className="flex gap-2">
              <button
                disabled={busy}
                onClick={() =>
                  run("respond_claim", { p_action: "return", p_amount: null })
                }
                className="h-11 flex-1 rounded bg-chip text-sm"
              >
                반품 받기
              </button>
              {claim.status === "open" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run("respond_claim", {
                      p_action: "dispute",
                      p_amount: null,
                    })
                  }
                  className="h-11 flex-1 rounded bg-chip text-sm"
                >
                  이의 있음
                </button>
              )}
            </div>
          </div>
        )}

      {open && !isSeller && claim.status === "refund_offered" && (
        <div className="mt-3 flex gap-2 border-t border-line pt-3">
          <button
            disabled={busy}
            onClick={() => run("answer_refund", { p_accept: true })}
            className="h-11 flex-1 rounded bg-accent text-sm font-bold text-white"
          >
            {order.payment_method === "direct" ? "환불 합의" : "수락 (거래 종료)"}
          </button>
          <button
            disabled={busy}
            onClick={() => run("answer_refund", { p_accept: false })}
            className="h-11 flex-1 rounded bg-chip text-sm"
          >
            거절
          </button>
        </div>
      )}

      {open && !isSeller && claim.status === "return_requested" && (
        <div className="mt-3 flex gap-2 border-t border-line pt-3">
          <input
            value={tracking}
            onChange={(e) => setTracking(e.target.value)}
            placeholder="반송 택배사·송장번호"
            className="h-11 w-0 grow rounded border border-line px-3 text-sm"
          />
          <button
            disabled={busy || !tracking.trim()}
            onClick={() => run("ship_return", { p_tracking: tracking })}
            className="h-11 rounded bg-accent px-4 text-sm font-bold text-white disabled:opacity-40"
          >
            반송 완료
          </button>
        </div>
      )}

      {open && isSeller && claim.status === "returning" && (
        <button
          disabled={busy}
          onClick={() => run("confirm_return", {})}
          className="mt-3 h-11 w-full rounded bg-accent text-sm font-bold text-white"
        >
          {order.payment_method === "direct" ? "반품 받음" : "반품 받음 (전액 환불)"}
        </button>
      )}

      {open && ["refund_pending", "refund_reported"].includes(claim.status) && <div className="mt-3 border-t border-line pt-3">
        {isSeller && claim.status === "refund_pending" && <button type="button" disabled={busy}
          onClick={() => { if (confirm("환불 송금 알림을 보낼까요?")) void run("report_direct_claim_refund", {}); }}
          className="h-11 w-full rounded bg-accent text-sm font-bold text-white disabled:opacity-40">환불 송금 알림</button>}
        {!isSeller && claim.status === "refund_reported" && <button type="button" disabled={busy}
          onClick={() => { if (confirm("환불금 수령을 확인할까요?")) void run("confirm_direct_claim_refund", {}); }}
          className="h-11 w-full rounded bg-accent text-sm font-bold text-white disabled:opacity-40">환불금 수령 확인</button>}
        {claim.refund_reported_at && <p className="mt-2 text-xs text-sub">송금 알림 {new Date(claim.refund_reported_at).toLocaleString("ko-KR")}</p>}
        <Link href="/support" className="mt-2 inline-flex min-h-11 items-center text-sm underline">환불 미수령·분쟁 문의</Link>
      </div>}
      {claim.refund_received_at && <p className="mt-2 text-xs text-sub">환불 수령 확인 {new Date(claim.refund_received_at).toLocaleString("ko-KR")}</p>}
      {open && !isSeller && ["open", "refund_offered", "return_requested", "disputed"].includes(claim.status) && (
        <button
          disabled={busy}
          onClick={() => run("withdraw_claim", {})}
          className="mx-auto mt-3 block text-xs text-sub underline"
        >
          클레임 취소
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-center text-xs text-point">{error}</p>}
    </Card>
  );
}
