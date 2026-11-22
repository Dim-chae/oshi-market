import Link from "next/link";
import type { ReactNode } from "react";
import { supportEmail } from "@/lib/support-contact";

const POLICY_LINKS = [
  { href: "/terms", label: "이용약관" },
  { href: "/privacy", label: "개인정보처리방침" },
  { href: "/policy", label: "운영정책" },
  { href: "/support", label: "문의·신고" },
] as const;

// 사업자 상호는 서비스명(오시마켓)과 별개다. 2026-11-22 상호 정정신청 기준.
const BUSINESS_INFO = [
  ["상호", "솔팅"],
  ["대표자", "김채원"],
  ["사업자등록번호", "669-17-02538"],
  ["사업장 주소", "전북특별자치도 전주시 덕진구 동부대로 737, 2층 201-가10호 (우아동3가)"],
] as const;

function BusinessItem({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex min-w-0 gap-1.5">
    <dt className="shrink-0 text-ink/50">{label}</dt>
    <dd className="min-w-0">{children}</dd>
  </div>;
}

export function SiteFooter() {
  const email = supportEmail();
  return <footer className="border-t border-line bg-card">
    <div className="mx-auto max-w-[480px] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 md:max-w-5xl md:px-6 md:pb-6 md:pt-3">
      <nav aria-label="서비스 정책" className="flex flex-wrap gap-x-4 text-xs text-ink">
        {POLICY_LINKS.map(({ href, label }) => <Link key={href} href={href}
          className={`inline-flex min-h-11 items-center underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${href === "/privacy" ? "font-bold" : ""}`}>
          {label}
        </Link>)}
      </nav>
      <div className="mt-1 text-xs leading-5 text-ink/70">
        <p className="font-bold text-ink">오시마켓 · 덕후 굿즈 중고거래</p>
        <dl aria-label="사업자 정보" className="mt-1 flex flex-wrap gap-x-3 break-keep">
          {BUSINESS_INFO.map(([label, value]) => <BusinessItem key={label} label={label}>{value}</BusinessItem>)}
          <BusinessItem label="연락처">
            {email ? <a href={`mailto:${encodeURIComponent(email)}`} className="underline-offset-4 hover:underline">{email}</a> : <Link href="/support" className="underline-offset-4 hover:underline">문의·신고 안내</Link>}
          </BusinessItem>
        </dl>
        <div className="mt-3 border-t border-line pt-3 text-ink/60 md:flex md:flex-wrap md:gap-x-4">
          <p>테스트 서비스 · 실제 결제·송금 금지</p>
          <p>이용자 간 거래 중개 · 오시마켓은 거래 당사자 아님</p>
          <p>거래 관련 문의·분쟁: 문의·신고 안내</p>
          <p>정책 초안 공개 · 정식 운영 전 확정 예정</p>
        </div>
      </div>
    </div>
  </footer>;
}
