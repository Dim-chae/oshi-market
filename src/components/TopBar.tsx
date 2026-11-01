import Link from "next/link";

export function TopBar({
  title,
  backHref,
}: {
  title: string;
  backHref?: string;
}) {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-card px-4 md:static md:px-0">
      {backHref && (
        <Link
          href={backHref}
          aria-label="뒤로"
          className="text-2xl leading-none"
        >
          ‹
        </Link>
      )}
      <h1 className="font-bold text-base">{title}</h1>
    </header>
  );
}
