import Link from "next/link";
import { TabBar } from "@/components/TabBar";
import { Bell } from "@/components/Bell";
import { CartIcon } from "@/components/CartIcon";
import { HomeFeed } from "@/components/HomeFeed";
import { getMarketplaceListings, getFranchises } from "@/lib/data";
import { BrandLogo } from "@/components/BrandLogo";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [franchises, items] = await Promise.all([getFranchises(), getMarketplaceListings()]);

  return (
    <>
      <header className="flex h-14 items-center justify-between bg-card px-4 md:hidden">
        <BrandLogo />
        <div className="flex items-center gap-4">
          <Link href="/search" aria-label="검색">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinecap="round"
              className="size-6"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </Link>
          <Bell />
          <CartIcon />
        </div>
      </header>

      <HomeFeed franchises={franchises} items={items} />

      <TabBar current="/" />
    </>
  );
}
