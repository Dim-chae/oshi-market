import Link from "next/link";
import { GOODS_TYPE_LABEL, type GoodsType } from "@/lib/types";
import { displayPhotoUrl } from "@/lib/dev-supabase";
import type { Showcase } from "@/lib/home-showcase";

export const shortcutTypes: GoodsType[] = ["plush", "mascot", "figure", "acrylic", "badge"];

// 홈 첫 화면: 실제 매물 사진으로 만든 장르 배너와 굿즈 종류 바로가기.
// 사진 매물이 없으면 배너를 숨기고, 사진 없는 종류는 글자만 둔다.
export function HomeDiscovery({ showcase, covers }: { showcase: Showcase | null; covers: Partial<Record<GoodsType, string>> }) {
  return <div className="bg-card md:pt-6">
    {showcase && <section aria-label="오시마켓 안내">
      <Link href={`/search?q=${encodeURIComponent(showcase.franchise)}`} data-home-showcase className="group flex h-[120px] items-stretch overflow-hidden bg-ink text-white focus-visible:outline-2 focus-visible:outline-offset-[-2px] md:h-[160px] md:rounded">
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-5 md:px-10">
          <span className="truncate text-lg font-bold leading-snug md:text-2xl">{showcase.franchise}</span>
          <span className="text-meta text-white/70 group-hover:underline">판매 중 {showcase.count} ›</span>
        </span>
        <span className="flex shrink-0">
          {showcase.photos.map((src, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={displayPhotoUrl(src)} alt="" className={`h-full w-[86px] object-cover md:w-[160px] ${index > 1 ? "hidden md:block" : ""}`} />
          ))}
        </span>
      </Link>
    </section>}
    <nav aria-label="굿즈 종류 바로가기" className="grid grid-cols-5 px-2 pt-4 pb-2 md:mx-auto md:max-w-xl md:px-0 md:pt-6">
      {shortcutTypes.map(type => <Link key={type} href={`/browse?type=${type}`} className="group flex min-h-11 min-w-0 flex-col items-center gap-1.5 py-1 text-xs focus-visible:outline-2">
        {covers[type]
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={displayPhotoUrl(covers[type])} alt="" className="size-14 rounded-full bg-chip object-cover" />
          : <span className="size-14 rounded-full bg-chip" />}
        {GOODS_TYPE_LABEL[type]}
      </Link>)}
    </nav>
  </div>;
}
