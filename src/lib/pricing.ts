import type { Listing, Product, Seller } from "./types";

// 안전결제 수수료. PG 원가 수준으로 구매자에게 붙인다 (요율은 PG 계약 후 확정)
export const BUYER_FEE_RATE = 0.03;

export type CartLine = { listing: Listing; product?: Product; seller: Seller };

export type SellerGroup = {
  seller: Seller;
  lines: CartLine[];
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

function priceGroup(seller: Seller, lines: CartLine[]): SellerGroup {
  const itemsTotal = lines.reduce((sum, l) => sum + l.listing.price, 0);
  const bundle = seller.bundleDiscount;
  const discount = bundle && lines.length >= bundle.minCount ? Math.round(itemsTotal * bundle.rate) : 0;
  const afterDiscount = itemsTotal - discount;
  const freeOver = seller.freeShippingOver;
  const isFree = freeOver !== undefined && afterDiscount >= freeOver;
  const shippingFee = isFree ? 0 : seller.shippingFee;
  return {
    seller,
    lines,
    itemsTotal,
    discount,
    shippingFee,
    total: afterDiscount + shippingFee,
    toFreeShipping: freeOver !== undefined && !isFree ? freeOver - afterDiscount : null,
  };
}

export function summarizeCart(lines: CartLine[]): CartSummary {
  const bySeller = new Map<string, CartLine[]>();
  for (const line of lines) {
    const group = bySeller.get(line.seller.id) ?? [];
    group.push(line);
    bySeller.set(line.seller.id, group);
  }
  const groups = [...bySeller.values()].map((group) => priceGroup(group[0].seller, group));
  const subtotal = groups.reduce((sum, g) => sum + g.total, 0);
  const buyerFee = Math.round(subtotal * BUYER_FEE_RATE);
  return { groups, subtotal, buyerFee, total: subtotal + buyerFee };
}
