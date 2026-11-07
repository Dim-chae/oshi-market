import type { ShipMethod } from "./types";

export function parseCartIds(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string =>
      typeof id === "string" && id.length > 0 && id.length <= 200 && !id.includes(",")))] : [];
  } catch { return []; }
}

export function parseCartShipping(raw: string | null): Record<string, ShipMethod> {
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, method]) => method === "normal" || method === "half"));
  } catch { return {}; }
}
