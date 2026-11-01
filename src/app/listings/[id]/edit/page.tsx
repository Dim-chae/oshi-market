import { notFound } from "next/navigation";
import { TopBar } from "@/components/TopBar";
import { SellForm } from "@/app/sell/SellForm";
import {
  getAllProducts,
  getFranchises,
  getListingDetail,
  getNameOptions,
} from "@/lib/data";

export const dynamic = "force-dynamic";

// 본인 매물인지는 저장할 때 DB 정책이 막는다
export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [detail, products, franchises, suggestions] = await Promise.all([
    getListingDetail(id),
    getAllProducts(),
    getFranchises(),
    getNameOptions(),
  ]);
  if (!detail) notFound();

  return (
    <>
      <TopBar title="매물 수정" backHref={`/listings/${id}`} />
      <SellForm
        products={products}
        franchises={franchises}
        suggestions={suggestions}
        initial={detail.listing}
      />
    </>
  );
}
