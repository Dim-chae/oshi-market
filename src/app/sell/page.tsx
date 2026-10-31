import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { getAllProducts, getFranchises, getNameSuggestions } from "@/lib/data";
import { SellForm } from "./SellForm";

export const dynamic = "force-dynamic";

export default async function SellPage() {
  const [products, franchises, suggestions] = await Promise.all([
    getAllProducts(),
    getFranchises(),
    getNameSuggestions(),
  ]);
  return (
    <>
      <TopBar title="판매 등록" />
      <SellForm products={products} franchises={franchises} suggestions={suggestions} />
      <TabBar current="/sell" />
    </>
  );
}
