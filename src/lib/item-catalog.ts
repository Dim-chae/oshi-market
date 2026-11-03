import type { GoodsType, Listing, Product } from "./types";

export type RecentTrade = { productId: string; price: number; completedAt: string };

export type CatalogItem = {
  key: string;
  href: string;
  name: string;
  franchise: string;
  character?: string;
  variant?: string;
  characters: string[];
  type: GoodsType;
  photo?: string;
  productId?: string;
  minPrice: number | null;
  recentTrade?: RecentTrade;
  offerCount: number;
  sellerIds: string[];
  newestAt: string;
  terms: string[];
  isSet: boolean;
  genres: string[];
};

export function groupHref(listing: Pick<Listing, "franchiseName" | "title" | "character" | "goodsType">) {
  const params = new URLSearchParams({ f: listing.franchiseName, t: listing.title ?? "", c: listing.character ?? "", type: listing.goodsType });
  return `/group?${params}`;
}

// 미연결 이름 묶음은 비교용이며 상품 ID와 원본 데이터는 바꾸지 않는다.
export function buildItemCatalog(products: Product[], listings: Listing[], franchiseNames: Record<string, string>, recentTrades: RecentTrade[] = []): CatalogItem[] {
  const items = new Map<string, CatalogItem>();
  const trades = new Map(recentTrades.map(trade => [trade.productId, trade]));
  for (const p of products) {
    if (p.pending) continue;
    items.set(`product:${p.id}`, {
      key: `product:${p.id}`, href: `/products/${p.id}`, name: p.name,
      franchise: franchiseNames[p.franchiseId] ?? "", character: p.character, characters: p.character ? [p.character] : [], variant: p.variant, type: p.type,
      photo: p.photo?.trim() || undefined, productId: p.id, minPrice: null, offerCount: 0, sellerIds: [], newestAt: "",
      recentTrade: trades.get(p.id),
      genres: [franchiseNames[p.franchiseId] ?? ""],
      terms: [p.name, p.originalName ?? "", p.catalogCode ?? "", p.series ?? "", p.variant ?? "", ...(p.aliases ?? [])], isSet: false,
    });
  }
  for (const l of listings) {
    if (l.status !== "active" || l.quantity <= 0) continue;
    const canonical = !l.isSet && l.productId ? items.get(`product:${l.productId}`) : undefined;
    // Hidden/pending product names never become fallback catalog metadata.
    if (!canonical && ((!l.isSet && l.productId) || !l.title)) continue;
    const href = l.isSet ? `/listings/${l.id}` : groupHref(l);
    const key = canonical?.key ?? (l.isSet ? `set:${l.id}` : `group:${href}`);
    let item = items.get(key);
    if (!item) {
      item = { key, href, name: l.title!, franchise: l.franchiseName, character: l.character,
        characters: l.isSet ? l.setCharacters : l.character ? [l.character] : [],
        type: l.goodsType, minPrice: null, offerCount: 0, sellerIds: [], newestAt: "", terms: l.isSet ? [l.title!, ...l.setCharacters, ...l.setFranchises] : [l.title!], isSet: l.isSet, genres: l.isSet ? l.setFranchises : [l.franchiseName] };
      items.set(key, item);
    }
    item.offerCount++;
    item.minPrice = Math.min(item.minPrice ?? l.price, l.price);
    if (!item.sellerIds.includes(l.sellerId)) item.sellerIds.push(l.sellerId);
    if (l.createdAt > item.newestAt) item.newestAt = l.createdAt;
  }
  return [...items.values()];
}

export type ItemOrder = "newest" | "price-asc" | "price-desc" | "offers";
export function selectCatalogItems(items: CatalogItem[], { query = "", franchise, character, type, order = "newest" }: {
  query?: string; franchise?: string; character?: string; type?: GoodsType; order?: ItemOrder;
} = {}): CatalogItem[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (query.trim().length > 200) return [];
  return items.filter(item => (!franchise || item.genres.includes(franchise)) && (!character || item.characters.includes(character)) &&
    (!type || item.type === type) && words.every(word => [item.franchise, item.character ?? "", ...item.terms].join(" ").toLocaleLowerCase().includes(word)))
    .sort((a, b) => {
      if (order.startsWith("price")) {
        if (a.minPrice === null) return b.minPrice === null ? a.key.localeCompare(b.key) : 1;
        if (b.minPrice === null) return -1;
        const price = order === "price-desc" ? b.minPrice - a.minPrice : a.minPrice - b.minPrice;
        if (price) return price;
      }
      return (order === "offers" ? b.offerCount - a.offerCount : 0) || b.newestAt.localeCompare(a.newestAt) || a.key.localeCompare(b.key);
    });
}

export function recommendCatalogItems(items: CatalogItem[], interests: string[], wishes: {product_id: string | null; franchise: string; keyword: string}[], sellerId?: string) {
  const ranked = selectCatalogItems(items.filter(i => !i.isSet && i.offerCount > 0 && (!sellerId || i.sellerIds.some(id => id !== sellerId))));
  const score = (i: CatalogItem) => (interests.includes(i.franchise) ? 40 : 0) + (wishes.some(w => w.product_id ? w.product_id === i.productId : w.franchise === i.franchise && w.keyword.trim() && selectCatalogItems([i], {query: w.keyword}).length) ? 100 : 0);
  return ranked.sort((a, b) => score(b) - score(a)).slice(0, 10);
}
