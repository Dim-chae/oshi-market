import Link from "next/link";
import { supportEmail } from "@/lib/support-contact";

const POLICY_LINKS = [
  { href: "/terms", label: "이용약관" },
  { href: "/privacy", label: "개인정보처리방침" },
  { href: "/policy", label: "운영정책" },
  { href: "/support", label: "문의·신고" },
] as const;

export function SiteFooter() {
  const email = supportEmail();
  return <footer className="border-t border-line bg-card">
    <div className="mx-auto max-w-[480px] px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 md:max-w-5xl md:px-6 md:py-8">
      <nav aria-label="서비스 정책" className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink">
        {POLICY_LINKS.map(({ href, label }) => <Link key={href} href={href}
          className={`inline-flex min-h-11 items-center underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${href === "/privacy" ? "font-bold" : ""}`}>
          {label}
        </Link>)}
      </nav>
      <div className="mt-5 space-y-4 text-xs leading-6 text-ink/70">
        <p className="font-bold text-ink">오시마켓 · 덕후 굿즈 중고거래</p>
        <dl aria-label="사업자 정보" className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-4 gap-y-2 break-keep">
          <dt>연락처</dt><dd><>{email ? <a href={`mailto:${encodeURIComponent(email)}`}>{email}</a> : <Link href="/support">문의·신고 안내</Link>}</></dd>
          <dt>상호</dt><dd>오시마켓</dd>
          <dt>대표자</dt><dd>김채원</dd>
          <dt>사업자등록번호</dt><dd>669-17-02538</dd>
          <dt>사업장 주소</dt><dd>전북특별자치도 전주시 덕진구 동부대로 737, 2층 201-가10호 (우아동3가)</dd>
        </dl>
        <div className="space-y-3 border-t border-line pt-4">
        <p>테스트 서비스 · 실제 결제·송금 금지</p>
        <p>이용자 간 거래 중개 · 오시마켓은 거래 당사자 아님<br /> 거래 관련 문의·분쟁: 문의·신고 안내</p>
        <p>정책 초안 공개 · 정식 운영 전 확정 예정</p>
        </div>
      </div>
    </div>
  </footer>;
}
