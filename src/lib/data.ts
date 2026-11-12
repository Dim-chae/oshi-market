import { readAllPages } from "./paged-read";
import { supabase } from "./supabase";
import { buildBrowseCatalog } from "./catalog";
import { buildItemCatalog, type RecentTrade } from "./item-catalog";
import type { SearchOrder } from "./search-order";
import type {
  Franchise,
  Listing,
  Product,
  ProductSummary,
  Seller,
  ShipMethod,
} from "./types";

export type ProductRow = {
  id: string;
  franchise_id: string;
  name: string;
  type: Product["type"];
  series: string | null;
  character: string | null;
  photo: string | null;
  status: "approved" | "pending";
  aliases: string[] | null;
  catalog_code?: string | null;
  original_name?: string | null;
  variant?: string | null;
  source_url?: string | null;
};
type SellerRow = {
  withdrawn_at?: string | null;
  seller_verifications?: { seller_id: string } | null;
  id: string;
  user_id: string | null;
  nickname: string;
  avatar_url: string | null;
  bio?: string;
  profile_genres?: string[];
  ship_fees: Record<ShipMethod, number>;
  store_chains: Seller["storeChains"];
  free_shipping_over: number | null;
  bundle_min_count: number | null;
  bundle_rate: number | null;
};
type ListingRow = {
  id: string;
  product_id: string | null;
  title: string | null;
  franchise_name: string;
  character: string | null;
  goods_type: Listing["goodsType"];
  seller_id: string;
  price: number;
  body_grade: Listing["bodyGrade"];
  box_grade: Listing["boxGrade"];
  sealed: boolean;
  quantity: number;
  memo: string | null;
  status: Listing["status"];
  photos: string[] | null;
  ship_methods: Listing["shipMethods"];
  ship_fees: Partial<Record<ShipMethod, number>>;
  is_set: boolean;
  set_franchises: string[];
  set_characters: string[];
  created_at: string;
};

export const toProduct = (r: ProductRow): Product => ({
  id: r.id,
  franchiseId: r.franchise_id,
  name: r.name,
  type: r.type,
  series: r.series ?? undefined,
  character: r.character ?? undefined,
  photo: r.photo ?? undefined,
  pending: r.status === "pending",
  aliases: r.aliases ?? [],
  catalogCode: r.catalog_code ?? undefined,
  originalName: r.original_name ?? undefined,
  variant: r.variant ?? undefined,
  sourceUrl: r.source_url ?? undefined,
});

const toSeller = (r: SellerRow): Seller => ({
  id: r.id,
  userId: r.user_id ?? undefined,
  nickname: r.nickname,
  verified: !!r.seller_verifications?.seller_id,
  avatarUrl: r.avatar_url ?? undefined,
  bio: r.bio ?? "",
  profileGenres: r.profile_genres ?? [],
  shipFees: r.ship_fees,
  storeChains: r.store_chains,
  freeShippingOver: r.free_shipping_over ?? undefined,
  bundleDiscount:
    r.bundle_min_count && r.bundle_rate
      ? { minCount: r.bundle_min_count, rate: Number(r.bundle_rate) }
      : undefined,
});

const toListing = (r: ListingRow): Listing => ({
  id: r.id,
  productId: r.product_id ?? undefined,
  title: r.title ?? undefined,
  franchiseName: r.franchise_name,
  character: r.character ?? undefined,
  goodsType: r.goods_type,
  sellerId: r.seller_id,
  price: r.price,
  bodyGrade: r.body_grade,
  boxGrade: r.box_grade,
  sealed: r.sealed,
  quantity: r.quantity ?? 1,
  memo: r.memo ?? undefined,
  status: r.status,
  photos: r.photos ?? [],
  shipMethods: r.ship_methods,
  shipFees: r.ship_fees,
  isSet: r.is_set,
  setFranchises: r.set_franchises,
  setCharacters: r.set_characters,
  createdAt: r.created_at,
});

function check<T>({
  data,
  error,
}: {
  data: T | null;
  error: { message: string } | null;
}): T {
  if (error) throw new Error(error.message);
  return data as T;
}

// 장르·캐릭터 목록은 거의 안 바뀌어서 서버(워커) 메모리에 5분 기억
const CACHE_MS = 5 * 60_000;
function cached<T>(load: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | undefined;
  let at = 0;
  return () => {
    if (!value || Date.now() - at > CACHE_MS) {
      at = Date.now();
      value = load().catch((e) => {
        value = undefined;
        throw e;
      });
    }
    return value;
  };
}

const franchiseRows = cached(async () =>
  check<{ id: string; name: string; aliases: string[] }[]>(
    await supabase.from("franchises").select("id, name, aliases").order("name"),
  ),
);
const characterRows = cached(async () =>
  check<{ franchise_id: string; name: string; aliases: string[] }[]>(
    await supabase.from("characters").select("franchise_id, name, aliases"),
  ),
);

export async function getFranchises(): Promise<Franchise[]> {
  // 브라우저에서 부를 땐 그때그때 (캐시는 서버에서만 의미 있음)
  if (typeof window !== "undefined")
    return check(
      await supabase
        .from("franchises")
        .select("id, name, aliases")
        .order("name"),
    );
  return franchiseRows();
}

export async function getAllProducts(): Promise<Product[]> {
  return check<ProductRow[]>(
    await supabase.from("products").select("*").order("name"),
  ).map(toProduct);
}

export async function searchCatalog(query:string):Promise<{items:ProductSummary[];failed:boolean}> {
  const {data,error}=await supabase.rpc("search_catalog",{p_query:query.trim()});
  if(error)return {items:[],failed:true};
  return {items:((data ?? []) as (ProductRow & {listing_count:number;min_price:number|null})[]).map(row=>({
    product:toProduct(row),listingCount:Number(row.listing_count),minPrice:row.min_price,photo:row.photo ?? undefined,
  })),failed:false};
}

// 판매 중 매물이 있는 장르만 (홈·검색 바로가기)
export async function getActiveFranchises(): Promise<Franchise[]> {
  const [all, rows] = await Promise.all([
    getFranchises(),
    supabase
      .from("listings")
      .select("franchise_name")
      .eq("status", "active")
      .then((res) => check<{ franchise_name: string | null }[]>(res)),
  ]);
  const names = new Set(rows.map((r) => r.franchise_name));
  return all.filter((f) => names.has(f.name));
}

async function getActiveListingRows(): Promise<ListingRow[]> {
  return check(
    await supabase.from("listings").select("*").eq("status", "active"),
  );
}

function summarize(
  products: Product[],
  listings: ListingRow[],
): ProductSummary[] {
  return products.map((product) => {
    const own = listings
      .filter((l) => l.product_id === product.id)
      .sort((a, b) => a.price - b.price);
    return {
      product,
      listingCount: own.length,
      minPrice: own.length ? own[0].price : null,
      photo: own.find((l) => l.photos?.length)?.photos?.[0],
    };
  });
}

// 매물 있는 것만, 매물 많은 순
export async function searchProducts(
  query: string,
  onlyWithListings = true,
): Promise<ProductSummary[]> {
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
    ...new Set(
      [...listings]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .flatMap((l) => (l.product_id ? [l.product_id] : [])),
    ),
  ].slice(0, limit);
  if (recentIds.length === 0) return [];
  const products = check<ProductRow[]>(
    await supabase.from("products").select("*").in("id", recentIds),
  ).map(toProduct);
  const byId = new Map(
    summarize(products, listings).map((s) => [s.product.id, s]),
  );
  return recentIds.map((id) => byId.get(id)!).filter(Boolean);
}

export async function getProduct(id: string): Promise<Product | undefined> {
  const row = check<ProductRow | null>(
    await supabase.from("products").select("*").eq("id", id).maybeSingle(),
  );
  return row ? toProduct(row) : undefined;
}

// 상품의 판매 중 매물, 싼 순. 판매자 정보 포함
export async function getProductListings(
  productId: string,
): Promise<{ listing: Listing; seller: Seller }[]> {
  const rows = await readAllPages<ListingRow & { sellers: SellerRow }>((from, to) => supabase
    .from("listings").select("*, sellers(*, seller_verifications(seller_id))")
    .eq("product_id", productId).eq("is_set", false).eq("status", "active")
    .gt("quantity", 0).is("removed_at", null).order("id").range(from, to));
  rows.sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
  return rows.map((r) => ({
    listing: toListing(r),
    seller: toSeller(r.sellers),
  }));
}

type ListingJoinRow = ListingRow & {
  products: ProductRow | null;
  sellers: SellerRow;
};

const toLine = (r: ListingJoinRow) => ({
  listing: toListing(r),
  product: r.products ? toProduct(r.products) : undefined,
  seller: toSeller(r.sellers),
});

export async function getBrowseCatalog(franchise: string, character?: string) {
  let query = supabase.from("listings")
    .select("*, products(*), sellers(*, seller_verifications(seller_id))")
    .eq("status", "active").eq("is_set", false)
    .eq("franchise_name", franchise)
    .order("created_at", { ascending: false });
  if (character) query = query.eq("character", character);
  return buildBrowseCatalog(check<ListingJoinRow[]>(await query).map(toLine));
}

export async function getListingDetail(id: string) {
  const row = check<ListingJoinRow | null>(
    await supabase
      .from("listings")
      .select("*, products(*), sellers(*, seller_verifications(seller_id))")
      .eq("id", id)
      .is("removed_at", null)
      .maybeSingle(),
  );
  return row ? toLine(row) : undefined;
}

// 장바구니에 담긴 매물 중 아직 판매 중인 것
export async function getCartLines(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = check<ListingJoinRow[]>(
    await supabase
      .from("listings")
      .select("*, products(*), sellers(*, seller_verifications(seller_id))")
      .in("id", ids)
      .eq("status", "active")
      .is("removed_at", null)
      .gt("quantity", 0),
  );
  return rows.map(toLine);
}

// 카탈로그에 없는 자유 매물, 최신 순
export async function getFreeListings({
  query = "",
  franchise,
  character,
  limit = 20,
}: {
  query?: string;
  franchise?: string;
  character?: string;
  limit?: number;
}) {
  let q = supabase
    .from("listings")
    .select("*, products(*), sellers(*, seller_verifications(seller_id))")
    .is("product_id", null)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (query.trim())
    q = q.or(`title.ilike.%${query.trim()}%,character.ilike.%${query.trim()}%`);
  // 장르로 모아 볼 땐 세트는 getSetListings로 따로
  if (franchise) q = q.eq("franchise_name", franchise).eq("is_set", false);
  if (character) q = q.eq("character", character);
  return check<ListingJoinRow[]>(await q).map(toLine);
}

// 이 장르(·캐릭터)가 들어 있는 세트 매물
export async function getSetListings(franchise: string, character?: string) {
  let q = supabase
    .from("listings")
    .select("*, products(*), sellers(*, seller_verifications(seller_id))")
    .eq("is_set", true)
    .eq("status", "active")
    .contains("set_franchises", [franchise])
    .order("created_at", { ascending: false });
  if (character) q = q.contains("set_characters", [character]);
  return check<ListingJoinRow[]>(await q).map(toLine);
}

// 작품 안 캐릭터별 매물 수 (매물 많은 순)
export async function getCharacters(
  franchise: string,
): Promise<{ name: string; count: number }[]> {
  const rows = check<{ character: string | null }[]>(
    await supabase
      .from("listings")
      .select("character")
      .eq("franchise_name", franchise)
      .eq("status", "active"),
  );
  const sets = check<{ set_characters: string[] }[]>(
    await supabase
      .from("listings")
      .select("set_characters")
      .eq("is_set", true)
      .eq("status", "active")
      .contains("set_franchises", [franchise]),
  );
  const counts = new Map<string, number>();
  const names = [
    ...rows.flatMap((r) => (r.character ? [r.character] : [])),
    ...sets.flatMap((r) => r.set_characters),
  ];
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

// 작품·캐릭터로 모은 카탈로그 상품
export async function getProductsByCharacter(
  franchise: string,
  character?: string,
): Promise<ProductSummary[]> {
  let q = supabase
    .from("listings")
    .select("*")
    .eq("franchise_name", franchise)
    .eq("status", "active")
    .not("product_id", "is", null);
  if (character) q = q.eq("character", character);
  const listings = check<ListingRow[]>(await q);
  const ids = [...new Set(listings.map((l) => l.product_id!))];
  if (ids.length === 0) return [];
  const products = check<ProductRow[]>(
    await supabase.from("products").select("*").in("id", ids),
  ).map(toProduct);
  return summarize(products, listings).sort(
    (a, b) => b.listingCount - a.listingCount,
  );
}

type NameOption = { name: string; aliases: string[] };

// 판매 등록 화면에서 고를 작품·캐릭터 목록. 판매자가 직접 쓴 이름도 함께
export type TitleOption = {
  title: string;
  franchise: string;
  character: string | null;
  goodsType: Listing["goodsType"];
};

export async function getNameOptions(): Promise<{
  franchises: NameOption[];
  characters: Record<string, NameOption[]>;
  // 다른 판매자가 직접 쓴 상품 이름. 같은 이름으로 모이게 자동완성에 쓴다
  titles: TitleOption[];
}> {
  const [franchiseRows, characterRows, listingRows] = await Promise.all([
    supabase
      .from("franchises")
      .select("id, name, aliases")
      .then((res) =>
        check<{ id: string; name: string; aliases: string[] }[]>(res),
      ),
    supabase
      .from("characters")
      .select("franchise_id, name, aliases")
      .order("id")
      .then((res) =>
        check<{ franchise_id: string; name: string; aliases: string[] }[]>(res),
      ),
    supabase
      .from("listings")
      .select(
        "franchise_name, character, title, goods_type, is_set, product_id",
      )
      .then((res) =>
        check<
          {
            franchise_name: string;
            character: string | null;
            title: string | null;
            goods_type: Listing["goodsType"];
            is_set: boolean;
            product_id: string | null;
          }[]
        >(res),
      ),
  ]);
  const titles: TitleOption[] = [];
  for (const r of listingRows) {
    if (!r.title || r.is_set || r.product_id) continue;
    if (
      titles.some(
        (t) => t.title === r.title && t.franchise === r.franchise_name,
      )
    )
      continue;
    titles.push({
      title: r.title,
      franchise: r.franchise_name,
      character: r.character,
      goodsType: r.goods_type,
    });
  }
  const nameById = new Map(franchiseRows.map((f) => [f.id, f.name]));
  const franchises: NameOption[] = franchiseRows.map(({ name, aliases }) => ({
    name,
    aliases,
  }));
  const characters: Record<string, NameOption[]> = {};
  for (const c of characterRows) {
    (characters[nameById.get(c.franchise_id)!] ??= []).push({
      name: c.name,
      aliases: c.aliases,
    });
  }
  for (const r of listingRows) {
    if (!franchises.some((f) => f.name === r.franchise_name))
      franchises.push({ name: r.franchise_name, aliases: [] });
    const list = (characters[r.franchise_name] ??= []);
    if (r.character && !list.some((c) => c.name === r.character))
      list.push({ name: r.character, aliases: [] });
  }
  return { franchises, characters, titles };
}

// 검색어가 작품·캐릭터 이름이나 별명과 같으면 그 작품·캐릭터로 (예: 먼작귀 → 치이카와, 토끼 → 우사기)
export async function resolveName(
  query: string,
): Promise<{ franchise: string; character?: string } | undefined> {
  const q = query.trim().toLowerCase().replace(/\s+/g, "");
  if (!q) return undefined;
  const same = (names: string[]) =>
    names.some((n) => n.toLowerCase().replace(/\s+/g, "") === q);
  const [franchises, characters] = await Promise.all([
    franchiseRows(),
    characterRows(),
  ]);
  const franchise = franchises.find((f) => same([f.name, ...f.aliases]));
  if (franchise) return { franchise: franchise.name };
  const character = characters.find((c) => same([c.name, ...c.aliases]));
  if (!character) return undefined;
  return {
    franchise: franchises.find((f) => f.id === character.franchise_id)!.name,
    character: character.name,
  };
}

export async function getSellerActiveCount(sellerId: string): Promise<number> {
  const { count, error } = await supabase
    .from("listings")
    .select("id", { count: "exact", head: true })
    .eq("seller_id", sellerId)
    .eq("status", "active");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

// 같은 장르에서 같은 이름으로 올라온 자유 매물, 싼 순
export async function getListingsByTitle(franchise: string, title: string, identity?: { character: string; type: Listing["goodsType"] }) {
  let query = supabase
      .from("listings")
      .select("*, products(*), sellers(*, seller_verifications(seller_id))")
      .eq("franchise_name", franchise)
      .eq("title", title)
      .is("product_id", null)
      .eq("is_set", false)
      .eq("status", "active").gt("quantity", 0).is("removed_at", null);
  if (identity) {
    query = query.eq("goods_type", identity.type);
    query = identity.character ? query.eq("character", identity.character) : query.or('character.is.null,character.eq.""');
  }
  return (await readAllPages<ListingJoinRow>((from, to) => query.order("id").range(from, to)))
    .map(toLine).sort((a, b) => a.listing.price - b.listing.price || a.listing.id.localeCompare(b.listing.id));
}

export type FeedItem = { listing: Listing; name: string; searchTerms?: string[] };

type FeedRow = ListingRow & { products: { name: string } | null };
const toFeed = (r: FeedRow): FeedItem => ({ listing: toListing(r), name: r.products?.name ?? r.title ?? "" });

export async function searchListings(query: string, order: SearchOrder): Promise<FeedItem[]> {
  return check<FeedRow[]>(await supabase.rpc("search_listing_feed", {
    p_query: query.trim(), p_order: order, p_limit: 120,
  })).map(toFeed);
}

// 장터는 카탈로그 연결 여부와 관계없이 공개 매물을 개별 표시한다.
export async function getMarketplaceListings(): Promise<FeedItem[]> {
  type MarketRow = ListingRow & { products: Pick<ProductRow, "name" | "aliases" | "original_name" | "catalog_code" | "series" | "variant" | "status"> | null };
  const rows = await readAllPages<MarketRow>((from, to) => supabase.from("listings")
    .select("*, products(name, aliases, original_name, catalog_code, series, variant, status)")
    .eq("status", "active").gt("quantity", 0).is("removed_at", null).order("id").range(from, to));
  return rows.map((row) => ({
    listing: toListing(row),
    name: row.title?.trim() || (row.products?.status === "approved" ? row.products.name : ""),
    searchTerms: row.products?.status === "approved" ? [row.products.name, ...(row.products.aliases ?? []), row.products.original_name ?? "", row.products.catalog_code ?? "", row.products.series ?? "", row.products.variant ?? ""] : [],
  })).filter(item => item.name.trim());
}

// 판매자·빈 장바구니 격자용: 판매 중 매물 최신순
export async function getFeed({ limit = 60, sellerId }: { limit?: number; sellerId?: string } = {}): Promise<FeedItem[]> {
  return check<FeedRow[]>(await supabase.from("listings").select("*, products(name)")
    .eq("status", "active").eq(sellerId ? "seller_id" : "status", sellerId ?? "active")
    .order("created_at", { ascending: false }).limit(limit)).map(toFeed);
}

// 판매자 페이지 머리: 프로필 + 판매 중 수 + 거래 완료 수
export async function getSellerProfile(id: string) {
  const row = check<SellerRow | null>(
    await supabase.from("sellers").select("*, seller_verifications(seller_id)").eq("id", id).maybeSingle(),
  );
  if (!row || row.withdrawn_at) return undefined;
  const [active, completed, reviews] = await Promise.all([
    getSellerActiveCount(id),
    supabase.rpc("seller_completed_count", { p_seller_id: id }),
    supabase.rpc("seller_reviews", { p_seller_id: id }),
  ]);
  const list = (reviews.data ?? []) as {
    rating: number;
    body: string | null;
    created_at: string;
    nickname: string;
  }[];
  return {
    seller: toSeller(row),
    trustAvailable: !completed.error && !reviews.error,
    active,
    completed: Number(completed.data ?? 0),
    reviews: list,
    rating: list.length
      ? list.reduce((s, r) => s + r.rating, 0) / list.length
      : null,
  };
}

export async function getItemCatalog() {
  const [products, listings, franchises] = await Promise.all([
    readAllPages<ProductRow>((from, to) => supabase.from("products").select("*").eq("status", "approved").order("id").range(from, to)),
    readAllPages<ListingRow>((from, to) => supabase.from("listings").select("*").eq("status", "active").gt("quantity", 0).is("removed_at", null).order("id").range(from, to)),
    getFranchises(),
  ]);
  const trades = await getRecentTrades(products.map(p => p.id));
  return buildItemCatalog(products.map(toProduct), listings.map(toListing), Object.fromEntries(franchises.map(f => [f.id, f.name])), trades);
}

export async function getRecentTrades(productIds: string[]): Promise<RecentTrade[]> {
  const trades: RecentTrade[] = [];
  for (let offset = 0; offset < productIds.length; offset += 500) {
    const { data, error } = await supabase.rpc("product_recent_trades", { p_ids: productIds.slice(offset, offset + 500) });
    // A missing migration or history outage must not prevent browsing active offers.
    if (error) {
      console.error("Recent trade lookup failed:", error.code);
      continue;
    }
    trades.push(...((data ?? []) as {product_id: string; price: number; completed_at: string}[])
      .map(row => ({ productId: row.product_id, price: row.price, completedAt: row.completed_at })));
  }
  return trades;
}
