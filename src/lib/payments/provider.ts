// Internal snapshots. Each adapter must verify and normalize provider evidence.
export type PaymentStatus = "READY" | "IN_PROGRESS" | "WAITING_FOR_DEPOSIT" | "DONE" | "CANCELED" | "PARTIAL_CANCELED" | "ABORTED" | "EXPIRED";
export type PaymentExpectation = { paymentKey: string; orderId: string; amount: number };
export type RefundEvidence = { operationKey: string; amount: number; transactionKey: string };
export type PaymentSnapshot = PaymentExpectation & { status: PaymentStatus; balanceAmount: number; refunds?: RefundEvidence[] };

export interface PaymentProvider {
  confirm(expected: PaymentExpectation, operationKey: string): Promise<PaymentSnapshot>;
  lookup(expected: PaymentExpectation): Promise<PaymentSnapshot>;
  cancel(expected: PaymentSnapshot, input: { amount: number; reason: string; operationKey: string }): Promise<PaymentSnapshot>;
}
