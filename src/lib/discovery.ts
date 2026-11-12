import { GOODS_TYPE_LABEL, type GoodsType } from "./types";

export type DiscoveryMode = "listings" | "catalog";
export type DiscoveryFilters = {
  f: string;
  c: string;
  q: string;
  type: GoodsType | "";
  sort: "newest" | "offers" | "price-asc" | "price-desc";
};

export function readDiscoveryFilters(params: Pick<URLSearchParams, "getAll">, mode: DiscoveryMode): DiscoveryFilters {
  const scalar = (key: string) => {
    const values = params.getAll(key);
    return values.length === 1 ? values[0].trim() : "";
  };
  const f = scalar("f"), type = scalar("type"), sort = scalar("sort");
  return {
    f, c: f ? scalar("c") : "", q: scalar("q"),
    type: Object.hasOwn(GOODS_TYPE_LABEL, type) ? type as GoodsType : "",
    sort: sort === "price-asc" || sort === "price-desc" ? sort : mode === "catalog" ? "offers" : "newest",
  };
}

export function changeDiscoveryFilters(current: DiscoveryFilters, patch: Partial<DiscoveryFilters>): DiscoveryFilters {
  const next = { ...current, ...patch };
  if (patch.f !== undefined && patch.f !== current.f) next.c = "";
  if (!next.f) next.c = "";
  return next;
}

export function discoveryHref(path: string, filters: DiscoveryFilters): string {
  const params = new URLSearchParams();
  for (const key of ["q", "f", "c", "type"] as const) if (filters[key]) params.set(key, filters[key]);
  if (filters.sort === "price-asc" || filters.sort === "price-desc") params.set("sort", filters.sort);
  return `${path}${params.size ? `?${params}` : ""}`;
}
