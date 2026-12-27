import type { FeedItem } from "./data";
import type { GoodsType } from "./types";

const hasPhoto = (item: FeedItem) => item.listing.photos.length > 0;

// 사진 있는 매물을 앞으로. 같은 그룹 안의 순서는 그대로 둔다.
export function photoFirst(items: FeedItem[]) {
  return [...items.filter(hasPhoto), ...items.filter(item => !hasPhoto(item))];
}

export type Showcase = { franchise: string; count: number; photos: string[] };

// 배너: 사진 있는 판매 중 매물이 가장 많은 장르와 그 최근 사진 3장. 사진 매물이 없으면 배너 없음.
export function pickShowcase(items: FeedItem[]): Showcase | null {
  const byGenre = new Map<string, FeedItem[]>();
  for (const item of items) {
    const genre = item.listing.isSet ? "" : item.listing.franchiseName;
    if (!genre) continue;
    byGenre.set(genre, [...(byGenre.get(genre) ?? []), item]);
  }
  let best: Showcase | null = null;
  for (const [franchise, list] of byGenre) {
    const photos = [...new Set(list.filter(hasPhoto).sort(newestFirst).map(item => item.listing.photos[0]))].slice(0, 3);
    if (!photos.length) continue;
    if (!best || photos.length > best.photos.length || (photos.length === best.photos.length && list.length > best.count)) best = { franchise, count: list.length, photos };
  }
  return best;
}

// 굿즈 종류 바로가기 사진: 종류마다 가장 최근 사진 매물의 첫 사진
export function typeCovers(items: FeedItem[], types: GoodsType[]) {
  const covers: Partial<Record<GoodsType, string>> = {};
  for (const item of [...items].filter(hasPhoto).sort(newestFirst)) {
    const type = item.listing.goodsType;
    if (types.includes(type) && !covers[type]) covers[type] = item.listing.photos[0];
  }
  return covers;
}

const newestFirst = (a: FeedItem, b: FeedItem) => b.listing.createdAt.localeCompare(a.listing.createdAt);
