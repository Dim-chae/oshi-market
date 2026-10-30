import { franchises, listings, products, sellers } from "./sample-data";
import type { Listing, Product, ProductSummary, Seller } from "./types";

function activeListings(productId: string): Listing[] {
  return listings
    .filter((l) => l.productId === productId && l.status === "active")
    .sort((a, b) => a.price - b.price);
}

function summarize(product: Product): ProductSummary {
  const active = activeListings(product.id);
  return {
    product,
    listingCount: active.length,
    minPrice: active.length ? active[0].price : null,
  };
}

export function getFranchises() {
  return franchises;
}

// 매물 있는 것만, 매물 많은 순
export function searchProducts(query: string, onlyWithListings = true): ProductSummary[] {
  const q = query.trim();
  return products
    .filter((p) => !q || p.name.includes(q))
    .map(summarize)
    .filter((s) => !onlyWithListings || s.listingCount > 0)
    .sort((a, b) => b.listingCount - a.listingCount);
}

export function getProduct(id: string): Product | undefined {
  return products.find((p) => p.id === id);
}

export function getProductListings(productId: string): Listing[] {
  return activeListings(productId);
}

export function getListing(id: string): Listing | undefined {
  return listings.find((l) => l.id === id);
}

export function getSeller(id: string): Seller | undefined {
  return sellers.find((s) => s.id === id);
}

export function getRecentProducts(limit = 6): ProductSummary[] {
  const recentIds = [...listings]
    .filter((l) => l.status === "active")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((l) => l.productId);
  const unique = [...new Set(recentIds)].slice(0, limit);
  return unique.map((id) => summarize(getProduct(id)!));
}

export function getAllProducts(): Product[] {
  return products;
}
