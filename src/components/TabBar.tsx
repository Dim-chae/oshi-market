"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";

// 24px 선 아이콘
const ICON: Record<string, React.ReactNode> = {
  "/": (
    <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
  ),
  "/search": (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  "/sell": (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  "/cart": (
    <>
      <path d="M5 7h14l-1.5 13h-11z" />
      <path d="M9 7a3 3 0 0 1 6 0" />
    </>
  ),
  "/me": (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </>
  ),
};

const TABS = [
  { href: "/", label: "홈" },
  { href: "/search", label: "검색" },
  { href: "/sell", label: "판매하기" },
  { href: "/cart", label: "장바구니" },
  { href: "/me", label: "MY" },
];

// children은 탭 바로 위에 같이 붙어 있는 바 (예: 장바구니 결제 바)
export function TabBar({
  current,
  children,
}: {
  current: string;
  children?: React.ReactNode;
}) {
  const { ids } = useCart();
  return (
    <div className="sticky bottom-0 mt-auto">
      {children}
      <nav className="flex h-15 md:hidden border-t border-line bg-card pb-[env(safe-area-inset-bottom)]">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex flex-1 flex-col items-center justify-center gap-1 text-[11px] ${
              tab.href === current ? "font-bold text-ink" : "text-sub"
            }`}
          >
            <span className="relative">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={tab.href === current ? 2 : 1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-6"
                aria-hidden="true"
              >
                {ICON[tab.href]}
              </svg>
              {tab.href === "/cart" && ids.length > 0 && (
                <span className="absolute -top-1 -right-2 min-w-4 rounded-full bg-point px-1 text-center text-[10px] leading-4 font-bold text-white">
                  {ids.length}
                </span>
              )}
            </span>
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
