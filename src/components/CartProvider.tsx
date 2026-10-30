"use client";

import { createContext, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "oshi-cart";

type CartContextValue = {
  ids: string[];
  add: (id: string) => void;
  remove: (id: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

// DB 붙이기 전까지 장바구니는 브라우저에만 저장
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setIds(JSON.parse(saved));
    } catch {}
  }, []);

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
