"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";

const TABS = [
  { href: "/", label: "홈" },
  { href: "/search", label: "검색" },
  { href: "/sell", label: "판매하기" },
  { href: "/cart", label: "장바구니" },
  { href: "/me", label: "MY" },
];

// children은 탭 바로 위에 같이 붙어 있는 바 (예: 장바구니 결제 바)
export function TabBar({ current, children }: { current: string; children?: React.ReactNode }) {
  const { ids } = useCart();
  return (
    <div className="sticky bottom-0 mt-auto">
      {children}
      <nav className="flex h-16 border-t border-line bg-card">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex flex-1 items-center justify-center text-xs ${
              tab.href === current ? "font-bold text-accent" : "text-sub"
            }`}
          >
            {tab.label}
            {tab.href === "/cart" && ids.length > 0 && ` ${ids.length}`}
          </Link>
        ))}
      </nav>
    </div>
  );
}
