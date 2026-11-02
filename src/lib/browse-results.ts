import type { GoodsType, Listing, ProductSummary } from "./types";

const goodsTypes = ["plush", "mascot", "figure", "acrylic", "badge", "stationery", "living", "bag", "apparel", "etc"] as const;
export type BrowseOrder = "offers" | "price-asc" | "price-desc";

export function parseBrowseFilters(params: { type?: string | string[]; sort?: string | string[] }) {
  const type = typeof params.type === "string" && goodsTypes.includes(params.type as GoodsType)
    ? params.type as GoodsType : undefined;
  const sort: BrowseOrder = params.sort === "price-asc" || params.sort === "price-desc" ? params.sort : "offers";
  return { type, sort };
}

export function browseResults(
  catalog: { products: ProductSummary[]; listings: Listing[] },
  sets: Listing[],
  type: GoodsType | undefined,
  sort: BrowseOrder,
) {
  const priceOrder = (a: number | null, b: number | null) => {
    if (a === null) return b === null ? 0 : 1;
    if (b === null) return -1;
    return sort === "price-desc" ? b - a : a - b;
  };
  const products = catalog.products.filter(s => !type || s.product.type === type).sort((a, b) =>
    (sort === "offers" ? b.listingCount - a.listingCount : priceOrder(a.minPrice, b.minPrice)) || a.product.id.localeCompare(b.product.id));
  const listings = (rows: Listing[]) => rows.filter(l => !type || l.goodsType === type).sort((a, b) =>
    (sort === "offers" ? b.createdAt.localeCompare(a.createdAt) : priceOrder(a.price, b.price)) || a.id.localeCompare(b.id));
  return { products, listings: listings(catalog.listings), sets: listings(sets) };
}
