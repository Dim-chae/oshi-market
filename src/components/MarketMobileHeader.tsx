import Link from "next/link";
import { BrandLogo } from "./BrandLogo";
import { Bell } from "./Bell";
import { CartIcon } from "./CartIcon";

export function MarketMobileHeader() {
  return <header className="flex h-14 items-center justify-between bg-card px-4 md:hidden">
    <Link href="/" aria-label="오시마켓"><BrandLogo /></Link>
    <div className="flex items-center gap-4">
      <Link href="/search" aria-label="검색" className="flex min-h-11 items-center">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" className="size-6" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      </Link>
      <Bell /><CartIcon />
    </div>
  </header>;
}
