import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { TopBar } from "@/components/TopBar";
import { getListingDetail } from "@/lib/data";
import { listingName } from "@/lib/format";
import { ReportForm } from "./ReportForm";

export const metadata: Metadata = { title: "판매글 신고 | 오시마켓", robots: { index: false, follow: true } };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getListingDetail(id);
  if (!detail) notFound();
  return <>
    <TopBar title="판매글 신고" backHref={`/listings/${id}`} />
    <div className="w-full max-w-xl self-center bg-card px-4 py-6">
      <p className="mb-6 break-words font-bold">{listingName(detail.listing, detail.product)}</p>
      <ReportForm listingId={id} />
    </div>
  </>;
}
