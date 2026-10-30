import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { getAllProducts } from "@/lib/data";
import { SellForm } from "./SellForm";

export const dynamic = "force-dynamic";

export default async function SellPage() {
  const products = await getAllProducts();
  return (
    <>
      <TopBar title="판매 등록" />
      <SellForm products={products} />
      <TabBar current="/sell" />
    </>
  );
}
