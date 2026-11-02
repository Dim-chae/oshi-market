export const REPORT_REASONS = {
  counterfeit: "가품 의심", prohibited: "금지 품목", fraud: "사기 의심", abuse: "욕설·개인정보 노출", other: "기타",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;
export type ListingReport = {
  id: string; listing_id: string | null; listing_title: string;
  reason: ReportReason; details: string; status: "pending" | "removed" | "dismissed";
  decision: string | null; created_at: string;
};
export const REPORT_STATUS = { pending: "접수", removed: "판매글 삭제", dismissed: "조치 없이 종결" } as const;
export function reportError(message: string) {
  if (message.includes("report limit")) return "접수 한도 초과 · 24시간 후 재시도";
  if (message.includes("listing unavailable")) return "신고 불가 · 삭제되거나 비공개인 판매글";
  if (message.includes("own listing")) return "본인 판매글 신고 불가";
  return "접수 실패 · 다시 시도";
}
