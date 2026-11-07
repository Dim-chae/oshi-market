"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ShipMethod } from "@/lib/types";
import { parseCartIds, parseCartShipping } from "@/lib/cart-storage";

const STORAGE_KEY = "oshi-cart";
const SHIP_KEY = "oshi-ship";
type CartState = { ids: string[]; ship: Record<string, ShipMethod> };
type CartContextValue = CartState & {
  add: (id: string) => void;
  remove: (id: string) => void;
  removeMany: (ids: string[]) => void;
  clear: () => void;
  setShip: (sellerId: string, method: ShipMethod) => void;
};
const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<CartState>({ ids: [], ship: {} });
  const firstSave = useRef(true);
  useEffect(() => {
    let ids: string[] = [], ship: Record<string, ShipMethod> = {};
    try { ids = parseCartIds(localStorage.getItem(STORAGE_KEY)); } catch {}
    try { ship = parseCartShipping(localStorage.getItem(SHIP_KEY)); } catch {}
    if (ids.length || Object.keys(ship).length) setState({ ids, ship });
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(ids)); } catch {}
    try { localStorage.setItem(SHIP_KEY, JSON.stringify(ship)); } catch {}
  }, []);
  useEffect(() => {
    if (firstSave.current) { firstSave.current = false; return; }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.ids)); } catch {}
    try { localStorage.setItem(SHIP_KEY, JSON.stringify(state.ship)); } catch {}
  }, [state]);
  const add = useCallback((id: string) => setState((current) => current.ids.includes(id) ? current : { ...current, ids: [...current.ids, id] }), []);
  const removeMany = useCallback((ids: string[]) => setState((current) => ({ ...current, ids: current.ids.filter((id) => !ids.includes(id)) })), []);
  const remove = useCallback((id: string) => removeMany([id]), [removeMany]);
  const clear = useCallback(() => setState((current) => ({ ...current, ids: [] })), []);
  const setShip = useCallback((sellerId: string, method: ShipMethod) => setState((current) => ({ ...current, ship: { ...current.ship, [sellerId]: method } })), []);
  const value = useMemo(() => ({ ...state, add, remove, removeMany, clear, setShip }), [state, add, remove, removeMany, clear, setShip]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
