"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";

export function CartIcon() {
  const { ids } = useCart();
  return (
    <Link href="/cart" aria-label="장바구니" className="relative flex size-11 items-center justify-center">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-6"
        aria-hidden="true"
      >
        <path d="M5 7h14l-1.5 13h-11z" />
        <path d="M9 7a3 3 0 0 1 6 0" />
      </svg>
      {ids.length > 0 && (
        <span className="absolute top-1.5 right-0.5 min-w-4 rounded-full bg-point px-1 text-center text-2xs leading-4 font-bold text-white">
          {ids.length}
        </span>
      )}
    </Link>
  );
}
