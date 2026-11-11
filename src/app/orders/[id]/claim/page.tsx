import { TopBar } from "@/components/TopBar";
import { OrderClaimDetail } from "./OrderClaimDetail";

export default async function OrderClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <>
    <TopBar title="클레임" backHref={`/orders/${id}`} />
    <OrderClaimDetail id={id} />
  </>;
}
