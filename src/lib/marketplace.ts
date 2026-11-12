import type { FeedItem } from "./data";
import type { GoodsType, Listing } from "./types";
import { orderSearchResults, type SearchOrder } from "./search-order";

export function listingGenres(listing: Listing): string[] {
  return listing.isSet ? listing.setFranchises : [listing.franchiseName];
}

export function listingCharacters(listing: Listing): string[] {
  return listing.isSet ? listing.setCharacters : listing.character ? [listing.character] : [];
}

export function selectMarketplaceListings(items: readonly FeedItem[], { query = "", franchise, character, type, order = "newest" }: {
  query?: string; franchise?: string; character?: string; type?: GoodsType; order?: SearchOrder;
} = {}): FeedItem[] {
  if (query.trim().length > 200) return [];
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matches = items.filter(({ listing, name, searchTerms = [] }) => {
    if (listing.status !== "active" || listing.quantity <= 0) return false;
    const genres = listingGenres(listing), characters = listingCharacters(listing);
    return (!franchise || genres.includes(franchise)) && (!character || characters.includes(character)) &&
      (!type || listing.goodsType === type) &&
      words.every(word => [name, ...genres, ...characters, ...searchTerms].join(" ").toLocaleLowerCase().includes(word));
  });
  return orderSearchResults(matches, order, matches.length);
}

export function marketplaceCharacters(items: readonly FeedItem[], franchise: string) {
  const counts = new Map<string, number>();
  for (const { listing } of selectMarketplaceListings(items, { franchise })) {
    for (const name of new Set(listingCharacters(listing))) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
