"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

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
    <form
      action="/search"
      onSubmit={(e) =>
        rememberSearch(new FormData(e.currentTarget).get("q")?.toString() ?? "")
      }
      className="sticky top-0 z-10 flex h-14 items-center gap-3 bg-card px-4 md:static md:px-0"
    >
      <Link
        href="/"
        aria-label="뒤로"
        className="text-2xl leading-none md:hidden"
      >
        ‹
      </Link>
      <input
        name="q"
        defaultValue={q}
        placeholder="검색"
        enterKeyHint="search"
        className="h-10 grow rounded bg-chip px-3 text-[15px] outline-none placeholder:text-sub"
      />
    </form>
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
