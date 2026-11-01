"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/CartProvider";
import { useAuth } from "@/components/useAuth";

export function ListingActions({
  listingId,
  sellerUserId,
}: {
  listingId: string;
  sellerUserId?: string;
}) {
  const { ids, add } = useCart();
  const router = useRouter();
  const user = useAuth();
  const inCart = ids.includes(listingId);

  if (user && user.id === sellerUserId) {
    return (
      <div className="sticky bottom-0 mt-auto flex items-center gap-3 border-t border-line bg-card p-4 md:static md:mt-4 md:px-0">
        <span className="grow text-sm text-sub">내 매물</span>
        <Link
          href={`/listings/${listingId}/edit`}
          className="rounded bg-ink px-5 py-3 text-sm font-bold text-white"
        >
          수정하기
        </Link>
      </div>
    );
  }

  return (
    <div className="sticky bottom-0 mt-auto flex gap-2 border-t border-line bg-card p-4 md:static md:mt-4 md:px-0">
      {inCart ? (
        <Link
          href="/cart"
          className="flex h-12 flex-1 items-center justify-center rounded border border-accent font-bold text-accent"
        >
          장바구니 보기
        </Link>
      ) : (
        <button
          onClick={() => add(listingId)}
          className="h-12 flex-1 rounded border border-accent font-bold text-accent"
        >
          장바구니 담기
        </button>
      )}
      <button
        onClick={() => {
          add(listingId);
          router.push("/cart");
        }}
        className="h-12 flex-1 rounded bg-accent font-bold text-white hover:bg-accent-dark"
      >
        바로 구매
      </button>
    </div>
  );
}
