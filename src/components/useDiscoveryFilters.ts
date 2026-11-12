"use client";

import { useSearchParams } from "next/navigation";
import { changeDiscoveryFilters, discoveryHref, readDiscoveryFilters, type DiscoveryFilters, type DiscoveryMode } from "@/lib/discovery";

export function useDiscoveryFilters(mode: DiscoveryMode) {
  const params = useSearchParams();
  const filters = readDiscoveryFilters(params, mode);
  const update = (patch: Partial<DiscoveryFilters>) => {
    const current = readDiscoveryFilters(new URLSearchParams(window.location.search), mode);
    const href = discoveryHref(window.location.pathname, changeDiscoveryFilters(current, patch));
    if (href !== window.location.pathname + window.location.search) window.history.pushState(null, "", href);
  };
  return [filters, update] as const;
}
