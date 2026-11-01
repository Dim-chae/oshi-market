import { Suspense } from "react";
import { TabBar } from "@/components/TabBar";
import { OrderList } from "./OrderList";

export default function OrdersPage() {
  return (
    <>
      <Suspense>
        <OrderList />
      </Suspense>
      <TabBar current="/me" />
    </>
  );
}
