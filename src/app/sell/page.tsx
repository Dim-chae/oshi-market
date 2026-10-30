import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { getAllProducts } from "@/lib/data";
import { SellForm } from "./SellForm";

export default function SellPage() {
  return (
    <>
      <TopBar title="판매 등록" />
      <SellForm products={getAllProducts()} />
      <TabBar current="/sell" />
    </>
  );
}
