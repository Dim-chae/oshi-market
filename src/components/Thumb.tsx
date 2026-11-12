import { displayPhotoUrl } from "@/lib/dev-supabase";
import type { GoodsType } from "@/lib/types";

// 사진이 없을 때 굿즈 종류별 그림
const ICON: Record<GoodsType | "default", React.ReactNode> = {
  plush: (
    <>
      <circle cx="17" cy="15" r="5" />
      <circle cx="31" cy="15" r="5" />
      <ellipse cx="24" cy="27" rx="13" ry="12" />
    </>
  ),
  mascot: (
    <>
      <circle
        cx="24"
        cy="10"
        r="4"
        fill="none"
        strokeWidth="2.5"
        stroke="currentColor"
      />
      <ellipse cx="24" cy="28" rx="10" ry="11" />
    </>
  ),
  figure: (
    <>
      <circle cx="24" cy="14" r="7" />
      <path d="M15 38c0-8 4-14 9-14s9 6 9 14z" />
      <rect x="12" y="38" width="24" height="4" rx="2" />
    </>
  ),
  acrylic: (
    <>
      <rect x="15" y="6" width="18" height="28" rx="4" />
      <rect x="11" y="36" width="26" height="5" rx="2.5" />
    </>
  ),
  badge: <circle cx="24" cy="24" r="15" />,
  stationery: <rect x="13" y="9" width="22" height="30" rx="3" />,
  living: (
    <>
      <path d="M12 14h20v16a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z" />
      <rect x="32" y="18" width="6" height="10" rx="3" />
    </>
  ),
  bag: (
    <>
      <path d="M10 18h28l-3 20H13z" />
      <rect x="18" y="9" width="12" height="11" rx="5" fill="none" strokeWidth="3" stroke="currentColor" />
    </>
  ),
  apparel: <path d="M17 9l-9 6 4 7 4-2v18h16V20l4 2 4-7-9-6c-1 3-4 5-7 5s-6-2-7-5z" />,
  etc: <rect x="11" y="11" width="26" height="26" rx="7" />,
  default: <rect x="11" y="11" width="26" height="26" rx="7" />,
};

export function GoodsIcon({ type, className = "w-1/2" }: { type?: GoodsType; className?: string }) {
  return <svg viewBox="0 0 48 48" fill="currentColor" className={className} aria-hidden="true">{ICON[type ?? "default"]}</svg>;
}

export function Thumb({
  src,
  type,
  className = "",
  alt = "",
  fit = "cover",
}: {
  src?: string;
  type?: GoodsType;
  className?: string;
  alt?: string;
  fit?: "cover" | "contain";
}) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={displayPhotoUrl(src)} alt={alt} className={`${fit === "contain" ? "object-contain" : "object-cover"} ${className}`} />;
  }
  return (
    <div
      className={`flex items-center justify-center bg-[#ececec] text-[#d6d6d6] ${className}`}
    >
      <GoodsIcon type={type} />
    </div>
  );
}
