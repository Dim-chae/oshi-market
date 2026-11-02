"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "./Bell";
import { useCart } from "./CartProvider";
import { rememberSearch } from "./RecentSearches";
import { BrandLogo } from "./BrandLogo";

const LINKS = [
  { href: "/sell", label: "판매하기" },
  { href: "/cart", label: "장바구니" },
  { href: "/me", label: "MY" },
];

// 넓은 화면(md 이상)에서만: 로고·검색·메뉴. 모바일은 하단 TabBar
export function DesktopHeader() {
  const path = usePathname();
  const { ids } = useCart();
  return (
    <header className="hidden border-b border-line bg-card md:block">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-6 px-6">
        <Link
          href="/"
          className="shrink-0 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <BrandLogo />
        </Link>
        <form
          action="/search"
          onSubmit={(e) =>
            rememberSearch(
              new FormData(e.currentTarget).get("q")?.toString() ?? "",
            )
          }
          className="grow"
        >
          <input
            name="q"
            placeholder="검색"
            className="h-10 w-full max-w-md rounded bg-bg px-3 text-sm outline-none"
          />
        </form>
        <nav className="flex items-center gap-5 text-sm">
          <Bell />
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={path.startsWith(l.href) ? "font-bold" : "text-sub"}
            >
              {l.label}
              {l.href === "/cart" && ids.length > 0 && (
                <span className="ml-1 font-bold text-point">{ids.length}</span>
              )}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
