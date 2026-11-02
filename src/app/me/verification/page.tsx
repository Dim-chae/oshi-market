import type { Metadata } from "next";
import { TopBar } from "@/components/TopBar";
import { VerificationStatus } from "./VerificationStatus";

export const metadata: Metadata = { title: "본인·계좌 인증 | 오시마켓", robots: { index: false, follow: true } };

export default function Page() {
  return <><TopBar title="본인·계좌 인증" backHref="/me" /><VerificationStatus /></>;
}
