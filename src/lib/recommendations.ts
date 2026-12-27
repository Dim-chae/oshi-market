import type { FeedItem } from "./data";

export type WishSignal = { product_id: string | null; franchise: string; keyword: string };
const normalize = (s: string) => s.trim().toLocaleLowerCase().replace(/\s+/g, "");
export function recommendListings(items: FeedItem[], interests: string[], wishes: WishSignal[] = [], sellerId?: string, limit = 10): FeedItem[] {
  const mine = new Set(interests.map(normalize));
  const anchor = Math.max(0, ...items.map(({ listing }) => Date.parse(listing.createdAt) || 0));
  const pool = items.filter(({ listing }) => listing.status === "active" && listing.quantity > 0 && listing.sellerId !== sellerId);
  const ranked = pool.map((item) => {
    const { listing, name } = item;
    const genres = [listing.franchiseName, ...listing.setFranchises].map(normalize);
    const exactWish = wishes.some((w) => (w.product_id && w.product_id === listing.productId) ||
      (genres.includes(normalize(w.franchise)) && w.keyword.trim() && w.keyword.trim().toLowerCase().split(/\s+/).every((word) => name.toLowerCase().includes(word))));
    const days = Math.max(0, (anchor - (Date.parse(listing.createdAt) || 0)) / 86_400_000);
    // 사진 있는 매물은 관심·위시보다 약하게 우대한다
    return { item, score: (exactWish ? 100 : 0) + (genres.some((g) => mine.has(g)) ? 40 : 0) + (listing.photos.length ? 20 : 0) + 15 / (1 + days) };
  });
  const selected: FeedItem[] = [];
  const sellers = new Map<string, number>();
  const genres = new Map<string, number>();
  while (ranked.length && selected.length < limit) {
    ranked.sort((a, b) => {
      const score = (r: typeof a) => r.score - (sellers.get(r.item.listing.sellerId) ?? 0) * 12 - (genres.get(r.item.listing.franchiseName) ?? 0) * 5;
      return score(b) - score(a) || b.item.listing.createdAt.localeCompare(a.item.listing.createdAt) || a.item.listing.id.localeCompare(b.item.listing.id);
    });
    const { item } = ranked.shift()!;
    selected.push(item);
    sellers.set(item.listing.sellerId, (sellers.get(item.listing.sellerId) ?? 0) + 1);
    genres.set(item.listing.franchiseName, (genres.get(item.listing.franchiseName) ?? 0) + 1);
  }
  return selected;
}
