import { SHIP_METHODS, shipFeeOf, type Listing, type Product, type Seller, type ShipMethod, type StoreMethod } from "./types";

// 안전결제 수수료. PG 원가 수준으로 구매자에게 붙인다 (요율은 PG 계약 후 확정)
export const BUYER_FEE_RATE = 0.03;

// 안전결제(오시마켓이 돈 보관) 또는 판매자 계좌로 직접 이체(수수료 없음, 보호 없음)
export type PaymentMethod = "safe" | "direct";

export type CartLine = { listing: Listing; product?: Product; seller: Seller };

export type SellerGroup = {
  seller: Seller;
  lines: CartLine[];
  // 담은 매물 모두가 가능한 배송 방법
  shipOptions: ShipMethod[];
  shipMethod: ShipMethod;
  // 편의점 택배 개수 한도를 넘어서 빠졌으면 그 한도
  storeLimit: number | null;
  itemsTotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  // 무료배송까지 남은 금액 (기준이 없거나 이미 달성했으면 null)
  toFreeShipping: number | null;
};

export type CartSummary = {
  groups: SellerGroup[];
  subtotal: number;
  buyerFee: number;
  total: number;
};

// 한 상자로 보내니까 담은 매물 중 제일 비싼 택배비 한 번
export const groupShipFee = (seller: Seller, lines: CartLine[], method: ShipMethod) =>
  Math.max(...lines.map((l) => shipFeeOf(l.listing, seller, method)));

function priceGroup(seller: Seller, lines: CartLine[], chosen?: ShipMethod, preferred?: StoreMethod): SellerGroup {
  const common = SHIP_METHODS.filter((m) => lines.every((l) => l.listing.shipMethods.includes(m)));
  const overLimit = lines.length > seller.storeMaxCount;
  const allowed = overLimit ? common.filter((m) => m === "normal") : common;
  // 같이 보낼 방법이 없으면 일반택배로
  const shipOptions: ShipMethod[] = allowed.length ? allowed : ["normal"];
  const storeLimit = overLimit && common.some((m) => m !== "normal") ? seller.storeMaxCount : null;
  // 고른 것 → 선호 편의점 → 제일 싼 것
  const shipMethod =
    chosen && shipOptions.includes(chosen)
      ? chosen
      : preferred && shipOptions.includes(preferred)
        ? preferred
        : [...shipOptions].sort((a, b) => groupShipFee(seller, lines, a) - groupShipFee(seller, lines, b))[0];
  const itemsTotal = lines.reduce((sum, l) => sum + l.listing.price, 0);
  const bundle = seller.bundleDiscount;
  const discount = bundle && lines.length >= bundle.minCount ? Math.round(itemsTotal * bundle.rate) : 0;
  const afterDiscount = itemsTotal - discount;
  const freeOver = seller.freeShippingOver;
  const isFree = freeOver !== undefined && afterDiscount >= freeOver;
  const shippingFee = isFree ? 0 : groupShipFee(seller, lines, shipMethod);
  return {
    seller,
    lines,
    shipOptions,
    shipMethod,
    storeLimit,
    itemsTotal,
    discount,
    shippingFee,
    total: afterDiscount + shippingFee,
    toFreeShipping: freeOver !== undefined && !isFree ? freeOver - afterDiscount : null,
  };
}

export function summarizeCart(
  lines: CartLine[],
  {
    ship = {},
    payment = "safe",
    preferred,
  }: { ship?: Record<string, ShipMethod>; payment?: PaymentMethod; preferred?: StoreMethod } = {},
): CartSummary {
  const bySeller = new Map<string, CartLine[]>();
  for (const line of lines) {
    const group = bySeller.get(line.seller.id) ?? [];
    group.push(line);
    bySeller.set(line.seller.id, group);
  }
  const groups = [...bySeller.values()].map((group) => priceGroup(group[0].seller, group, ship[group[0].seller.id], preferred));
  const subtotal = groups.reduce((sum, g) => sum + g.total, 0);
  const buyerFee = payment === "safe" ? Math.round(subtotal * BUYER_FEE_RATE) : 0;
  return { groups, subtotal, buyerFee, total: subtotal + buyerFee };
}
