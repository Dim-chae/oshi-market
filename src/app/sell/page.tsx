import { TradeAccessGate } from "@/components/TradeAccessGate";
import { TopBar } from "@/components/TopBar";
import { getAllProducts, getFranchises, getNameOptions } from "@/lib/data";
import { SellForm } from "./SellForm";

export const dynamic = "force-dynamic";

export default async function SellPage({searchParams}: {searchParams:Promise<{product?:string}>}) {
  const {product:productId} = await searchParams;
  const [products, franchises, suggestions] = await Promise.all([
    getAllProducts(),
    getFranchises(),
    getNameOptions(),
  ]);
  const catalogProduct = products.find(p=>p.id===productId && !p.pending);
  return (
    <>
      <TopBar title="판매 등록" backHref="/" />
      <TradeAccessGate purpose="sell" next={catalogProduct?`/sell?product=${encodeURIComponent(catalogProduct.id)}`:"/sell"}>
      <SellForm
        key={catalogProduct?.id ?? "new"}
        catalogProduct={catalogProduct}
        products={products}
        franchises={franchises}
        suggestions={suggestions}
      />
      </TradeAccessGate>
    </>
  );
}
