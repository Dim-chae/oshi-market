// The application entry point is server.ts. This transport accepts test keys only.
export type PaymentStatus = "READY" | "IN_PROGRESS" | "WAITING_FOR_DEPOSIT" | "DONE" | "CANCELED" | "PARTIAL_CANCELED" | "ABORTED" | "EXPIRED";
export type PaymentExpectation = { paymentKey: string; orderId: string; amount: number };
export type RefundEvidence = { operationKey: string; amount: number; transactionKey: string };
export type PaymentSnapshot = PaymentExpectation & { status: PaymentStatus; balanceAmount: number; refunds?: RefundEvidence[] };
export type PaymentFailure = "configuration" | "invalid_input" | "unknown_outcome" | "unavailable" | "invalid_response";

export class PaymentError extends Error {
  constructor(public readonly kind: PaymentFailure) {
    super(`Payment operation failed: ${kind}`);
    this.name = "PaymentError";
  }
}

const ORIGIN = "https://api.tosspayments.com";
const statuses = new Set<PaymentStatus>(["READY", "IN_PROGRESS", "WAITING_FOR_DEPOSIT", "DONE", "CANCELED", "PARTIAL_CANCELED", "ABORTED", "EXPIRED"]);
const integer = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const validToken = (value: unknown, limit: number) => typeof value === "string" && value.length > 0 && value.length <= limit && !/[\s\u0000-\u001f\u007f]/.test(value);
function expectPayment(input: PaymentExpectation) {
  if (!validToken(input.paymentKey, 200) || input.paymentKey === "." || input.paymentKey === ".." || typeof input.orderId !== "string" || !/^[A-Za-z0-9_=-]{6,64}$/.test(input.orderId) || !integer(input.amount) || input.amount === 0)
    throw new PaymentError("invalid_input");
}
function idempotency(value: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_=-]{1,300}$/.test(value)) throw new PaymentError("invalid_input");
}
function snapshot(raw: unknown, expected: PaymentExpectation): PaymentSnapshot {
  if (!raw || typeof raw !== "object") throw new PaymentError("invalid_response");
  const data = raw as Record<string, unknown>;
  if (data.paymentKey !== expected.paymentKey || data.orderId !== expected.orderId || data.totalAmount !== expected.amount || data.currency !== "KRW" || !statuses.has(data.status as PaymentStatus) || !integer(data.balanceAmount) || data.balanceAmount > expected.amount)
    throw new PaymentError("invalid_response");
  if ((data.status === "DONE" && data.balanceAmount !== expected.amount) || (data.status === "CANCELED" && data.balanceAmount !== 0) || (data.status === "PARTIAL_CANCELED" && (data.balanceAmount === 0 || data.balanceAmount === expected.amount))) throw new PaymentError("invalid_response");
  const refunds: RefundEvidence[] = [];
  if (Array.isArray(data.cancels)) {
    for (const entry of data.cancels) {
      if (!entry || typeof entry !== "object") continue;
      const record = entry as Record<string, unknown>;
      const marker = typeof record.cancelReason === "string" ? /^oshi-refund:([0-9a-f-]{36})$/.exec(record.cancelReason) : null;
      if (marker && record.cancelStatus === "DONE" && integer(record.cancelAmount) && record.cancelAmount > 0 && validToken(record.transactionKey, 200)) {
        refunds.push({operationKey: marker[1], amount: record.cancelAmount, transactionKey: record.transactionKey as string});
      }
    }
  }
  return { paymentKey: expected.paymentKey, orderId: expected.orderId, amount: expected.amount, status: data.status as PaymentStatus, balanceAmount: data.balanceAmount, ...(refunds.length ? {refunds} : {}) };
}

export function createTossTestClient(config: {
  mode: string | undefined;
  clientKey: string | undefined;
  secretKey: string | undefined;
  request?: typeof fetch;
  timeoutMs?: number;
}) {
  const { mode, clientKey, secretKey } = config;
  const client = /^test_(g?ck)_[A-Za-z0-9_-]+$/.exec(clientKey ?? "");
  const secret = /^test_(g?sk)_[A-Za-z0-9_-]+$/.exec(secretKey ?? "");
  if (mode !== "test" || !client || !secret || client[1].startsWith("g") !== secret[1].startsWith("g"))
    throw new PaymentError("configuration");
  const timeoutMs = config.timeoutMs ?? 10_000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000) throw new PaymentError("configuration");
  const request = config.request ?? fetch;
  const authorization = `Basic ${btoa(`${secretKey}:`)}`;

  async function call(path: string, method: "GET" | "POST", body?: unknown, key?: string) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await request(`${ORIGIN}${path}`, {
        method, redirect: "error", cache: "no-store", signal: controller.signal,
        headers: { Authorization: authorization, "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!response.ok) {
        // No provider body is exposed: it may contain payment or customer data.
        throw new PaymentError(method === "GET" ? "unavailable" : "unknown_outcome");
      }
      try { return await response.json() as unknown; }
      catch { throw new PaymentError(method === "POST" ? "unknown_outcome" : "invalid_response"); }
    } catch (error) {
      if (error instanceof PaymentError) throw error;
      throw new PaymentError(method === "POST" ? "unknown_outcome" : "unavailable");
    } finally { clearTimeout(timer); }
  }

  return {
    async confirm(expected: PaymentExpectation, operationKey: string): Promise<PaymentSnapshot> {
      expectPayment(expected); idempotency(operationKey);
      const result = snapshot(await call("/v1/payments/confirm", "POST", {
        paymentKey: expected.paymentKey, orderId: expected.orderId, amount: expected.amount,
      }, operationKey), expected);
      if (result.status !== "DONE" || result.balanceAmount !== expected.amount) throw new PaymentError("invalid_response");
      return result;
    },
    async lookup(expected: PaymentExpectation): Promise<PaymentSnapshot> {
      expectPayment(expected);
      return snapshot(await call(`/v1/payments/${encodeURIComponent(expected.paymentKey)}`, "GET"), expected);
    },
    async cancel(expected: PaymentSnapshot, input: { amount: number; reason: string; operationKey: string }): Promise<PaymentSnapshot> {
      expectPayment(expected); idempotency(input.operationKey);
      if (!["DONE", "PARTIAL_CANCELED"].includes(expected.status) || !integer(expected.balanceAmount) || expected.balanceAmount > expected.amount || !integer(input.amount) || input.amount === 0 || input.amount > expected.balanceAmount || typeof input.reason !== "string" || !input.reason.trim() || input.reason.trim().length > 200 || /[\u0000-\u001f\u007f]/.test(input.reason))
        throw new PaymentError("invalid_input");
      const balance = expected.balanceAmount - input.amount;
      const result = snapshot(await call(`/v1/payments/${encodeURIComponent(expected.paymentKey)}/cancel`, "POST", {
        cancelReason: input.reason.trim(), cancelAmount: input.amount,
      }, input.operationKey), expected);
      if (result.balanceAmount !== balance || result.status !== (balance === 0 ? "CANCELED" : "PARTIAL_CANCELED")) throw new PaymentError("invalid_response");
      return result;
    },
  };
}
