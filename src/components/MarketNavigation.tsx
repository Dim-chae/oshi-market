"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { changeDiscoveryFilters, discoveryHref, readDiscoveryFilters } from "@/lib/discovery";
import { GOODS_TYPE_LABEL, type GoodsType } from "@/lib/types";

export function MarketNavigation() {
  const path = usePathname();
  const params = useSearchParams();
  const catalog = path === "/catalog";
  const filters = readDiscoveryFilters(params, catalog ? "catalog" : "listings");
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  const categoryPath = catalog ? "/catalog" : "/browse";
  const categoryHref = (type: GoodsType | "") => discoveryHref(categoryPath, changeDiscoveryFilters(filters, { type }));
  const chooseCategory = (event: MouseEvent<HTMLAnchorElement>, type: GoodsType | "") => {
    setOpen(false);
    if ((path === "/catalog" || path === "/browse") && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault(); window.history.pushState(null, "", categoryHref(type));
    }
  };
  const tab = "inline-flex min-h-13 items-center gap-1.5 border-b-2 px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-[-2px] md:px-5";
  return <nav aria-label="거래 탐색" className="relative z-20 flex shrink-0 items-center gap-1 border-b border-line bg-card px-4 md:px-0">
    <div ref={container} className="relative mr-2 shrink-0 md:mr-5">
      <button ref={button} type="button" aria-label="카테고리" aria-expanded={open} aria-controls="market-categories" onClick={() => setOpen(!open)} className="flex min-h-13 items-center gap-2 pr-2 text-sm font-bold focus-visible:outline-2">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 5h16M2 10h16M2 15h16" /></svg>카테고리
      </button>
      {open && <nav id="market-categories" aria-label="카테고리 선택" className="absolute left-0 top-full z-30 max-h-[65dvh] w-52 overflow-y-auto rounded border border-line bg-card p-2">
        {[["", "전체 카테고리"], ...Object.entries(GOODS_TYPE_LABEL)].map(([value, label]) => <Link key={value} href={categoryHref(value as GoodsType | "")} onClick={event => chooseCategory(event, value as GoodsType | "")} className={`flex min-h-11 items-center rounded px-3 text-sm hover:bg-chip focus-visible:outline-2 ${filters.type === value ? "bg-chip font-bold" : ""}`}>{label}</Link>)}
      </nav>}
    </div>
    <Link href="/" aria-current={!catalog ? "page" : undefined} className={`${tab} ${!catalog ? "border-ink font-bold" : "border-transparent text-ink/60"}`}>매물</Link>
    <Link href={discoveryHref("/catalog", filters)} aria-current={catalog ? "page" : undefined} className={`${tab} ${catalog ? "border-ink font-bold" : "border-transparent text-ink/60"}`}>카탈로그 <span className="rounded border border-line px-1 text-[10px] leading-4">베타</span></Link>
  </nav>;
}
