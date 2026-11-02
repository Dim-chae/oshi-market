import type { Listing, Product, ProductSummary } from "./types";

export function isCatalogReady(product: Product): boolean {
  return !product.pending && Boolean(product.photo?.trim());
}

export function buildBrowseCatalog(
  items: { listing: Listing; product?: Product }[],
): { products: ProductSummary[]; listings: Listing[] } {
  const products = new Map<string, ProductSummary>();
  const listings: Listing[] = [];
  for (const { listing, product } of items) {
    if (product && isCatalogReady(product)) {
      const summary = products.get(product.id);
      if (summary) {
        summary.listingCount++;
        summary.minPrice = Math.min(summary.minPrice!, listing.price);
      } else {
        products.set(product.id, {
          product, listingCount: 1, minPrice: listing.price, photo: product.photo,
        });
      }
    } else {
      listings.push({ ...listing, title: listing.title || product?.name });
    }
  }
  return {
    products: [...products.values()].sort((a, b) => b.listingCount - a.listingCount),
    listings,
  };
}
