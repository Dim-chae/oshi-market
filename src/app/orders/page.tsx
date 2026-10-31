import { Suspense } from "react";
import { TabBar } from "@/components/TabBar";
import { TopBar } from "@/components/TopBar";
import { OrderList } from "./OrderList";

export default function OrdersPage() {
  return (
    <>
      <TopBar title="주문 내역" backHref="/me" />
      <Suspense>
        <OrderList />
      </Suspense>
      <TabBar current="/me" />
    </>
  );
}
