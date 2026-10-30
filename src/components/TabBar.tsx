import Link from "next/link";

const TABS = [
  { href: "/", label: "홈" },
  { href: "/search", label: "검색" },
  { href: "/sell", label: "판매하기" },
];

export function TabBar({ current }: { current: string }) {
  return (
    <nav className="sticky bottom-0 mt-auto flex h-16 border-t border-line bg-card">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={`flex flex-1 items-center justify-center text-xs ${
            tab.href === current ? "font-bold text-accent" : "text-sub"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
