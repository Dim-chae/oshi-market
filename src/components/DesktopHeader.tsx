"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "./Bell";
import { useCart } from "./CartProvider";
import { rememberSearch } from "./RecentSearches";
import { BrandLogo } from "./BrandLogo";
import { SearchField } from "./SearchField";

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
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-4 px-6 lg:gap-6">
        <Link
          href="/"
          className="shrink-0 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <BrandLogo />
        </Link>
        <form
          action="/search"
          role="search"
          aria-label="사이트 검색"
          onSubmit={(e) =>
            rememberSearch(
              new FormData(e.currentTarget).get("q")?.toString() ?? "",
            )
          }
          className="min-w-0 flex-1"
        >
          <SearchField />
        </form>
        <nav className="flex shrink-0 items-center gap-4 text-sm lg:gap-5">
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
