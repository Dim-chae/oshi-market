type PendingRequest = { fingerprint: string; id: string };
type RequestStorage = Pick<Storage, "getItem" | "setItem">;
export const CHECKOUT_REQUEST_KEY = "oshi-cart-order-request";

export function checkoutRequestId(
  buyerId: string,
  payload: unknown,
  current: PendingRequest | null,
  storage: RequestStorage | null,
  createId: () => string = () => crypto.randomUUID(),
): PendingRequest {
  const fingerprint = JSON.stringify([buyerId, payload]);
  if (current?.fingerprint === fingerprint) return current;
  try {
    const stored = JSON.parse(storage?.getItem(CHECKOUT_REQUEST_KEY) ?? "null");
    if (stored?.fingerprint === fingerprint && typeof stored.id === "string" &&
      /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(stored.id)) return stored;
  } catch {}
  const next = { fingerprint, id: createId() };
  try { storage?.setItem(CHECKOUT_REQUEST_KEY, JSON.stringify(next)); } catch {}
  return next;
}

export type CheckoutGroup = {
  p_seller_id: string; p_listing_ids: string[]; p_ship_method: string;
  p_name: string; p_phone: string; p_address: string;
  p_pickup_chain: string | null; p_pickup_store: string | null;
};
export type CheckoutPayload = { payment: "safe" | "direct"; pg: boolean; groups: CheckoutGroup[] };
export type RecoverableCheckout = { request: PendingRequest; payload: CheckoutPayload };

export function readCheckoutRequest(buyerId: string, storage: RequestStorage | null): RecoverableCheckout | null {
  try {
    const request = JSON.parse(storage?.getItem(CHECKOUT_REQUEST_KEY) ?? "null");
    if (!request || typeof request.id !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(request.id) || typeof request.fingerprint !== "string") return null;
    const [buyer, payload] = JSON.parse(request.fingerprint);
    if (buyer !== buyerId || !payload || !["safe", "direct"].includes(payload.payment) || typeof payload.pg !== "boolean" || !Array.isArray(payload.groups) || !payload.groups.length) return null;
    if (!payload.groups.every((g: CheckoutGroup) => g && typeof g.p_seller_id === "string" && Array.isArray(g.p_listing_ids) && g.p_listing_ids.every((id) => typeof id === "string"))) return null;
    return { request, payload };
  } catch { return null; }
}
