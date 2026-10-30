import { supabase } from "./supabase";
import type { Franchise, Listing, Product, ProductSummary, Seller } from "./types";

type ProductRow = { id: string; franchise_id: string; name: string; type: Product["type"]; series: string | null };
type SellerRow = {
  id: string;
  nickname: string;
  shipping_fee: number;
  free_shipping_over: number | null;
  bundle_min_count: number | null;
  bundle_rate: number | null;
};
type ListingRow = {
  id: string;
  product_id: string;
  seller_id: string;
  price: number;
  body_grade: Listing["bodyGrade"];
  box_grade: Listing["boxGrade"];
  sealed: boolean;
  memo: string | null;
  status: Listing["status"];
  created_at: string;
};

const toProduct = (r: ProductRow): Product => ({
  id: r.id,
  franchiseId: r.franchise_id,
  name: r.name,
  type: r.type,
  series: r.series ?? undefined,
});

const toSeller = (r: SellerRow): Seller => ({
  id: r.id,
  nickname: r.nickname,
  shippingFee: r.shipping_fee,
  freeShippingOver: r.free_shipping_over ?? undefined,
  bundleDiscount:
    r.bundle_min_count && r.bundle_rate ? { minCount: r.bundle_min_count, rate: Number(r.bundle_rate) } : undefined,
});

const toListing = (r: ListingRow): Listing => ({
  id: r.id,
  productId: r.product_id,
  sellerId: r.seller_id,
  price: r.price,
  bodyGrade: r.body_grade,
  boxGrade: r.box_grade,
  sealed: r.sealed,
  memo: r.memo ?? undefined,
  status: r.status,
  createdAt: r.created_at,
});

function check<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

export async function getFranchises(): Promise<Franchise[]> {
  return check(await supabase.from("franchises").select("id, name"));
}

export async function getAllProducts(): Promise<Product[]> {
  return check<ProductRow[]>(await supabase.from("products").select("*").order("name")).map(toProduct);
}

async function getActiveListingRows(): Promise<ListingRow[]> {
  return check(await supabase.from("listings").select("*").eq("status", "active"));
}

function summarize(products: Product[], listings: ListingRow[]): ProductSummary[] {
  return products.map((product) => {
    const prices = listings.filter((l) => l.product_id === product.id).map((l) => l.price);
    return { product, listingCount: prices.length, minPrice: prices.length ? Math.min(...prices) : null };
  });
}

// 매물 있는 것만, 매물 많은 순
export async function searchProducts(query: string, onlyWithListings = true): Promise<ProductSummary[]> {
  const q = query.trim();
  let productQuery = supabase.from("products").select("*");
  if (q) productQuery = productQuery.ilike("name", `%${q}%`);
  const [products, listings] = await Promise.all([
    productQuery.then((res) => check<ProductRow[]>(res).map(toProduct)),
    getActiveListingRows(),
  ]);
  return summarize(products, listings)
    .filter((s) => !onlyWithListings || s.listingCount > 0)
    .sort((a, b) => b.listingCount - a.listingCount);
}

export async function getRecentProducts(limit = 6): Promise<ProductSummary[]> {
  const listings = await getActiveListingRows();
  const recentIds = [
    ...new Set([...listings].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((l) => l.product_id)),
  ].slice(0, limit);
  if (recentIds.length === 0) return [];
  const products = check<ProductRow[]>(await supabase.from("products").select("*").in("id", recentIds)).map(toProduct);
  const byId = new Map(summarize(products, listings).map((s) => [s.product.id, s]));
  return recentIds.map((id) => byId.get(id)!).filter(Boolean);
}

export async function getProduct(id: string): Promise<Product | undefined> {
  const row = check<ProductRow | null>(await supabase.from("products").select("*").eq("id", id).maybeSingle());
  return row ? toProduct(row) : undefined;
}

// 상품의 판매 중 매물, 싼 순. 판매자 정보 포함
export async function getProductListings(productId: string): Promise<{ listing: Listing; seller: Seller }[]> {
  const rows = check<(ListingRow & { sellers: SellerRow })[]>(
    await supabase
      .from("listings")
      .select("*, sellers(*)")
      .eq("product_id", productId)
      .eq("status", "active")
      .order("price"),
  );
  return rows.map((r) => ({ listing: toListing(r), seller: toSeller(r.sellers) }));
}

export async function getListingDetail(
  id: string,
): Promise<{ listing: Listing; product: Product; seller: Seller } | undefined> {
  const row = check<(ListingRow & { products: ProductRow; sellers: SellerRow }) | null>(
    await supabase.from("listings").select("*, products(*), sellers(*)").eq("id", id).maybeSingle(),
  );
  return row ? { listing: toListing(row), product: toProduct(row.products), seller: toSeller(row.sellers) } : undefined;
}

// 장바구니에 담긴 매물 중 아직 판매 중인 것
export async function getCartLines(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = check<(ListingRow & { products: ProductRow; sellers: SellerRow })[]>(
    await supabase.from("listings").select("*, products(*), sellers(*)").in("id", ids).eq("status", "active"),
  );
  return rows.map((r) => ({ listing: toListing(r), product: toProduct(r.products), seller: toSeller(r.sellers) }));
}
