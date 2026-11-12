import Link from "next/link";
import { GOODS_TYPE_LABEL, type GoodsType } from "@/lib/types";
import { GoodsIcon } from "./Thumb";

const shortcuts: GoodsType[] = ["plush", "mascot", "figure", "acrylic", "badge"];

export function HomeDiscovery() {
  return <div className="bg-card px-4 pt-5 md:px-0 md:pt-6">
    <section aria-label="오시마켓 안내" className="relative flex min-h-48 items-center overflow-hidden rounded bg-[#f5efe8] px-6 py-7 md:min-h-60 md:px-10">
      <div className="relative z-10">
        <p className="text-[11px] font-bold tracking-[0.16em] text-ink/60">OSHI MARKET</p>
        <h2 className="mt-3 text-[26px] font-black leading-tight tracking-tight md:text-[38px]">좋아하는 굿즈를<br />한곳에서</h2>
        <Link href="/search" className="mt-5 inline-flex min-h-10 items-center gap-4 rounded bg-ink px-4 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-4">굿즈 찾기 <span aria-hidden="true">↗</span></Link>
      </div>
      <svg aria-hidden="true" viewBox="0 0 320 240" className="absolute -right-9 bottom-0 w-52 text-ink md:right-7 md:w-80" fill="none">
        <g transform="rotate(12 195 120)"><rect x="135" y="28" width="136" height="180" rx="4" fill="#fff" stroke="currentColor" strokeWidth="2" /><path d="M151 45h104v112H151z" fill="#e8dbc8" /><path d="m175 184 6 6 13-13" stroke="currentColor" strokeWidth="2" /></g>
        <g transform="rotate(-13 112 144)"><rect x="43" y="50" width="136" height="180" rx="4" fill="#fff" stroke="currentColor" strokeWidth="2" /><path d="M59 67h104v112H59z" fill="#f3ccd8" /><path d="M111 142 84 116c-20-20 9-44 27-21 18-23 47 1 27 21z" fill="#f05283" /><path d="M61 200h56m-56 10h34" stroke="currentColor" strokeWidth="2" /></g>
        <path d="m284 65 4-12 4 12 12 4-12 4-4 12-4-12-12-4z" fill="currentColor" />
      </svg>
    </section>
    <nav aria-label="굿즈 종류 바로가기" className="grid grid-cols-5 gap-2 py-6 md:mx-auto md:max-w-2xl md:py-8">
      {shortcuts.map(type => <Link key={type} href={`/browse?type=${type}`} className="group flex min-w-0 flex-col items-center gap-2 text-xs focus-visible:outline-2 md:text-sm">
        <span className="flex size-13 items-center justify-center rounded border border-line bg-[#faf9f6] group-hover:border-ink md:size-16"><GoodsIcon type={type} className="size-8 text-ink/80" /></span>
        {GOODS_TYPE_LABEL[type]}
      </Link>)}
    </nav>
  </div>;
}
