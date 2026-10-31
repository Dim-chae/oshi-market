"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ShipMethod } from "@/lib/types";

const STORAGE_KEY = "oshi-cart";
const SHIP_KEY = "oshi-ship";

type CartContextValue = {
  ids: string[];
  add: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
  // 판매자별로 고른 배송 방법
  ship: Record<string, ShipMethod>;
  setShip: (sellerId: string, method: ShipMethod) => void;
};

const CartContext = createContext<CartContextValue | null>(null);

// DB 붙이기 전까지 장바구니는 브라우저에만 저장
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);
  const [ship, setShipState] = useState<Record<string, ShipMethod>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setIds(JSON.parse(saved));
      const savedShip = localStorage.getItem(SHIP_KEY);
      if (savedShip) setShipState(JSON.parse(savedShip));
    } catch {}
  }, []);

  function setShip(sellerId: string, method: ShipMethod) {
    const next = { ...ship, [sellerId]: method };
    setShipState(next);
    try {
      localStorage.setItem(SHIP_KEY, JSON.stringify(next));
    } catch {}
  }

  function save(next: string[]) {
    setIds(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }

  return (
    <CartContext.Provider
      value={{
        ids,
        add: (id) => !ids.includes(id) && save([...ids, id]),
        remove: (id) => save(ids.filter((x) => x !== id)),
        clear: () => save([]),
        ship,
        setShip,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
