import { TradeAccessGate } from "@/components/TradeAccessGate";
import { TopBar } from "@/components/TopBar";
import { getAllProducts, getFranchises, getNameOptions } from "@/lib/data";
import { SellForm } from "./SellForm";

export const dynamic = "force-dynamic";

export default async function SellPage() {
  const [products, franchises, suggestions] = await Promise.all([
    getAllProducts(),
    getFranchises(),
    getNameOptions(),
  ]);
  return (
    <>
      <TopBar title="판매 등록" backHref="/" />
      <TradeAccessGate purpose="sell" next="/sell">
      <SellForm
        products={products}
        franchises={franchises}
        suggestions={suggestions}
      />
      </TradeAccessGate>
    </>
  );
}
