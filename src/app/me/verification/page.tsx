import type { Metadata } from "next";
import { TopBar } from "@/components/TopBar";
import { VerificationStatus } from "./VerificationStatus";
import { getLoginNext } from "@/lib/login";

export const metadata: Metadata = { title: "본인·계좌 인증 | 오시마켓", robots: { index: false, follow: true } };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const candidate = getLoginNext(typeof params.next === "string" ? params.next : null);
  const pathname = new URL(candidate, "https://oshi.market").pathname;
  const next = ["/me", "/sell", "/checkout"].includes(pathname) ? candidate : "/me";
  return <><TopBar title="본인·계좌 인증" backHref={next} /><VerificationStatus next={next} /></>;
}
