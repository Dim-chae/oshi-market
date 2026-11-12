import { ListingExplorer } from "@/components/ListingExplorer";
import { MarketMobileHeader } from "@/components/MarketMobileHeader";
import { MarketNavigation } from "@/components/MarketNavigation";
import { TabBar } from "@/components/TabBar";
import { getFranchises, getMarketplaceListings } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function BrowsePage() {
  const [items, franchises] = await Promise.all([getMarketplaceListings(), getFranchises()]);
  return <>
    <MarketMobileHeader /><MarketNavigation />
    <ListingExplorer items={items} franchises={franchises} />
    <TabBar current="/" />
  </>;
}
