"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/CartProvider";

export function ListingActions({ listingId }: { listingId: string }) {
  const { ids, add } = useCart();
  const router = useRouter();
  const inCart = ids.includes(listingId);

  return (
    <div className="sticky bottom-0 mt-auto flex gap-2 border-t border-line bg-card p-4">
      {inCart ? (
        <Link href="/cart" className="flex h-13 flex-1 items-center justify-center rounded-2xl border border-accent font-bold text-accent">
          장바구니 보기
        </Link>
      ) : (
        <button onClick={() => add(listingId)} className="h-13 flex-1 rounded-2xl border border-accent font-bold text-accent">
          장바구니 담기
        </button>
      )}
      <button
        onClick={() => {
          add(listingId);
          router.push("/cart");
        }}
        className="h-13 flex-1 rounded-2xl bg-accent font-bold text-white hover:bg-accent-dark"
      >
        바로 구매
      </button>
    </div>
  );
}
