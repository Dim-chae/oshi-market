import Image from "next/image";

export function BrandLogo() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
      <Image src="/icon.svg" alt="" width={28} height={28} unoptimized />
      <span className="text-xl font-black tracking-tight text-accent">
        오시마켓
      </span>
    </span>
  );
}
