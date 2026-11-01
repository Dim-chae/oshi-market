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
  etc: <rect x="11" y="11" width="26" height="26" rx="7" />,
  default: <rect x="11" y="11" width="26" height="26" rx="7" />,
};

export function Thumb({
  src,
  type,
  className = "",
  alt = "",
}: {
  src?: string;
  type?: GoodsType;
  className?: string;
  alt?: string;
}) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={`object-cover ${className}`} />;
  }
  return (
    <div
      className={`flex items-center justify-center bg-[#ececec] text-[#d6d6d6] ${className}`}
    >
      <svg viewBox="0 0 48 48" fill="currentColor" className="w-1/2">
        {ICON[type ?? "default"]}
      </svg>
    </div>
  );
}
