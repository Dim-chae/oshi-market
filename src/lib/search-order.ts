import type { FeedItem } from "./data";

export const SEARCH_ORDERS = [
  { value: "newest", label: "최신순" },
  { value: "price-asc", label: "낮은 가격순" },
  { value: "price-desc", label: "높은 가격순" },
] as const;

export type SearchOrder = typeof SEARCH_ORDERS[number]["value"];

export function parseSearchOrder(value: unknown): SearchOrder {
  return SEARCH_ORDERS.find((option) => option.value === value)?.value ?? "newest";
}

export function orderSearchResults(items: readonly FeedItem[], order: SearchOrder, limit: number): FeedItem[] {
  return [...items].sort((a, b) => {
    const price = order === "price-asc" ? a.listing.price - b.listing.price
      : order === "price-desc" ? b.listing.price - a.listing.price : 0;
    return price || b.listing.createdAt.localeCompare(a.listing.createdAt)
      || a.listing.id.localeCompare(b.listing.id);
  }).slice(0, limit);
}
