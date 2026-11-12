import Link from "next/link";
import { TopBar } from "./TopBar";

export type PolicySection = { title: string; paragraphs: readonly string[] };

export function PolicyDocument({ title, sections, children, showSupportLink = true }: {
  title: string;
  sections: readonly PolicySection[];
  children?: React.ReactNode;
  showSupportLink?: boolean;
}) {
  return <>
    <TopBar title={title} backHref="/" />
    <main className="w-full bg-card px-4 py-7 md:mx-auto md:max-w-3xl md:px-0 md:py-10">
      <p className="mb-8 border-b border-line pb-5 text-sm leading-relaxed">
        테스트 서비스 정책 초안 · 수정일 2026. 11. 12.<br />
        실제 결제·송금 금지. 운영자 정보·보관기간 등 확인 후 정식 정책 확정 예정.
      </p>
      <div className="space-y-8">
        {sections.map(({ title, paragraphs }) => <section key={title}>
          <h2 className="mb-3 text-base font-bold">{title}</h2>
          <div className="space-y-3 text-sm leading-7">
            {paragraphs.map(text => <p key={text}>{text}</p>)}
          </div>
        </section>)}
        {children}
      </div>
      {showSupportLink && <Link href="/support" className="mt-9 inline-flex min-h-11 items-center text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">문의·신고 안내</Link>}
    </main>
  </>;
}
