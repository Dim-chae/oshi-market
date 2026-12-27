import { displayPhotoUrl } from "@/lib/dev-supabase";
import type { GoodsType } from "@/lib/types";

// 사진이 없으면 그림 없이 연한 회색 면만 둔다
export function Thumb({
  src,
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
    <div data-photo-empty className={`bg-[#ececec] ${className}`} />
  );
}
