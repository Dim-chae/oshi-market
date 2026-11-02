"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SearchField } from "./SearchField";

const KEY = "oshi-searches";

function load(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function store(list: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}

// 검색할 때 기록 (최근 10개, 브라우저에만)
export function rememberSearch(q: string) {
  const term = q.trim();
  if (term) store([term, ...load().filter((x) => x !== term)].slice(0, 10));
}

export function SearchForm({ q }: { q: string }) {
  return (
    <div className="sticky top-0 z-10 bg-card px-4 py-3 md:static md:px-0">
      <form
        action="/search"
        role="search"
        aria-label="매물 검색"
        onSubmit={(e) =>
          rememberSearch(new FormData(e.currentTarget).get("q")?.toString() ?? "")
        }
        className="flex items-center gap-3"
      >
        <Link
          href="/"
          aria-label="뒤로"
          className="inline-flex min-h-11 min-w-6 items-center text-2xl leading-none md:hidden"
        >
          ‹
        </Link>
        <SearchField key={q} defaultValue={q} />
      </form>
      <p className="mt-2 text-sm text-ink/70">장르명·캐릭터명·상품명으로 매물 검색</p>
    </div>
  );
}

export function RecentSearches() {
  const [list, setList] = useState<string[] | null>(null);
  useEffect(() => setList(load()), []);
  if (!list || list.length === 0) return null;

  const update = (next: string[]) => {
    setList(next);
    store(next);
  };

  return (
    <section className="bg-card px-4 pt-3 pb-5 md:px-0">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-base font-bold">최근 검색</h2>
        <button onClick={() => update([])} className="text-xs text-sub">
          전체 삭제
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {list.map((term) => (
          <span
            key={term}
            className="flex items-center rounded border border-line text-[13px]"
          >
            <Link
              href={`/search?q=${encodeURIComponent(term)}`}
              onClick={() => rememberSearch(term)}
              className="py-1.5 pl-3"
            >
              {term}
            </Link>
            <button
              onClick={() => update(list.filter((x) => x !== term))}
              aria-label={`${term} 삭제`}
              className="px-2 py-1.5 text-sub"
            >
              ×
            </button>
          </span>
        ))}
      </div>
    </section>
  );
}
