import { TabBar } from "@/components/TabBar";
import { HomeFeed } from "@/components/HomeFeed";
import { HomeDiscovery, shortcutTypes } from "@/components/HomeDiscovery";
import { pickShowcase, typeCovers } from "@/lib/home-showcase";
import { MarketMobileHeader } from "@/components/MarketMobileHeader";
import { MarketNavigation } from "@/components/MarketNavigation";
import { getMarketplaceListings, getFranchises } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [franchises, items] = await Promise.all([getFranchises(), getMarketplaceListings()]);

  return (
    <>
      <MarketMobileHeader />
      <MarketNavigation />
      <HomeDiscovery showcase={pickShowcase(items)} covers={typeCovers(items, shortcutTypes)} />

      <HomeFeed franchises={franchises} items={items} />

      <TabBar current="/" />
    </>
  );
}
