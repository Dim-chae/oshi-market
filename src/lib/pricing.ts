import { getListing, getProduct, getSeller } from "./data";
import type { Listing, Product, Seller } from "./types";

// 안전결제 수수료. PG 원가 수준으로 구매자에게 붙인다 (요율은 PG 계약 후 확정)
export const BUYER_FEE_RATE = 0.03;

export type CartLine = { listing: Listing; product: Product };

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

export function summarizeCart(listingIds: string[]): CartSummary {
  const bySeller = new Map<string, CartLine[]>();
  for (const id of listingIds) {
    const listing = getListing(id);
    if (!listing || listing.status !== "active") continue;
    const lines = bySeller.get(listing.sellerId) ?? [];
    lines.push({ listing, product: getProduct(listing.productId)! });
    bySeller.set(listing.sellerId, lines);
  }
  const groups = [...bySeller].map(([sellerId, lines]) => priceGroup(getSeller(sellerId)!, lines));
  const subtotal = groups.reduce((sum, g) => sum + g.total, 0);
  const buyerFee = Math.round(subtotal * BUYER_FEE_RATE);
  return { groups, subtotal, buyerFee, total: subtotal + buyerFee };
}
