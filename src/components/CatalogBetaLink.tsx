import Link from "next/link";

export function CatalogBetaLink({ href = "/catalog" }: { href?: string }) {
  return <Link href={href} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm underline underline-offset-4">
    카탈로그 <span className="rounded border border-line px-1 py-0.5 text-[10px] no-underline">베타</span>
  </Link>;
}
