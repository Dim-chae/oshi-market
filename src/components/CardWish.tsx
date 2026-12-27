"use client";

import Link from "next/link";
import { useWishedProducts } from "./useWishedProducts";

const heart = (filled: boolean) => <svg aria-hidden="true" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className="size-[22px] drop-shadow-[0_0_1px_rgba(0,0,0,0.35)]"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>;

// 카탈로그 상품에 연결된 매물 사진 위의 위시 버튼
export function CardWish({ productId, name, franchise }: { productId: string; name: string; franchise: string }) {
  const { user, wishes, toggle } = useWishedProducts();
  const place = "absolute right-1 bottom-1 flex size-11 items-center justify-center text-white focus-visible:outline-2";
  if (user === null) return <Link href={`/login?next=/products/${productId}`} aria-label={`${name} 위시 추가`} className={place}>{heart(false)}</Link>;
  const wished = Boolean(wishes?.has(productId));
  return <button type="button" disabled={!wishes} aria-pressed={wished} aria-label={`${name} 위시 ${wished ? "해제" : "추가"}`}
    onClick={() => void toggle(productId, name, franchise)} className={`${place} ${wished ? "text-point" : ""}`}>{heart(wished)}</button>;
}
