import { TopBar } from "@/components/TopBar";
import { OrderDetail } from "./OrderDetail";

export default async function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      <TopBar title="주문 상세" backHref="/orders" />
      <OrderDetail id={id} />
    </>
  );
}
