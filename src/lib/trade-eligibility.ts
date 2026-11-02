export type TradeEligibility = { identityVerified: boolean; bankVerified: boolean };

export function parseTradeEligibility(value: unknown): TradeEligibility | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (typeof data.identity_verified !== "boolean" || typeof data.bank_verified !== "boolean") return null;
  return { identityVerified: data.identity_verified, bankVerified: data.bank_verified };
}

export function tradeAllowed(eligibility: TradeEligibility | null, purpose: "buy" | "sell") {
  return eligibility?.identityVerified === true && (purpose === "buy" || eligibility.bankVerified === true);
}

export function tradeVerificationEnabled(value = process.env.NEXT_PUBLIC_TRADE_VERIFICATION_ENABLED) {
  return value === "true";
}
