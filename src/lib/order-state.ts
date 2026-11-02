import { ORDER_STATUS_LABEL, type Order } from "./types";

type OrderState = Pick<Order, "status" | "payment_method" | "direct_payment_status" | "ship_change_fee">;

export function canShipOrder(order: Pick<Order, "status" | "payment_method" | "direct_payment_status">) {
  return order.status === "accepted" &&
    (order.payment_method === "safe" || order.direct_payment_status === "confirmed");
}

export function needsSellerOrder(order: OrderState) {
  return (order.status === "paid" && order.ship_change_fee === null) ||
    (order.status === "accepted" && order.direct_payment_status === "payment_reported") ||
    canShipOrder(order) || order.status === "claimed";
}

export function needsBuyerOrder(order: OrderState) {
  return order.status === "shipped" || order.status === "claimed" ||
    (order.status === "paid" && order.ship_change_fee !== null) ||
    (order.status === "accepted" && order.direct_payment_status === "awaiting_payment");
}

export function orderStatusLabel(order: Pick<Order, "status" | "payment_method" | "direct_payment_status">) {
  if (order.payment_method === "direct") {
    if (order.status === "accepted") {
      if (order.direct_payment_status === "awaiting_payment") return "입금 대기";
      if (order.direct_payment_status === "payment_reported") return "입금 확인 대기";
      if (order.direct_payment_status !== "confirmed") return "입금 상태 확인 필요";
    }
    if (order.status === "declined") return "판매자 취소";
    if (order.status === "cancelled") return "주문 취소";
    if (order.status === "expired") return "기한 만료";
  }
  return ORDER_STATUS_LABEL[order.status];
}
