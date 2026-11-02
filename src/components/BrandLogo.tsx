import Image from "next/image";

export function BrandLogo() {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
      <Image src="/icon.svg" alt="" width={32} height={32} unoptimized />
      <span className="text-[22px] font-black tracking-tight text-accent">
        오시마켓
      </span>
    </span>
  );
}
