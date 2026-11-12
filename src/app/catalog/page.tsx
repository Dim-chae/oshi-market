import { CatalogExplorer } from "@/components/CatalogExplorer";
import { MarketMobileHeader } from "@/components/MarketMobileHeader";
import { MarketNavigation } from "@/components/MarketNavigation";
import { TabBar } from "@/components/TabBar";
import { getItemCatalog } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const items = (await getItemCatalog()).filter(item => item.productId);
  return <>
    <MarketMobileHeader /><MarketNavigation />
    <CatalogExplorer items={items} />
    <TabBar current="/" />
  </>;
}
