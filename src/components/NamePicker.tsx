"use client";

import { useState } from "react";
import { hangulIncludes } from "@/lib/hangul";

const MAX_SHOWN = 5;

export type NameOption = { name: string; aliases: string[] };

// 목록에서 고르는 입력칸. 별명·초성으로도 찾고, 목록에 없으면 친 그대로 쓸 수 있다
export function NamePicker({
  options,
  value,
  onChange,
  placeholder,
}: {
  options: NameOption[];
  value: string;
  onChange: (name: string) => void;
  placeholder: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  if (value) {
    const picked = options.find((o) => o.name === value);
    return (
      <div className="flex h-11 items-center justify-between rounded-xl border border-accent bg-accent-soft px-3 text-sm">
        <span>
          <b>{value}</b>
          {picked?.aliases[0] && <span className="text-sub"> ({picked.aliases[0]})</span>}
        </span>
        <button
          type="button"
          onClick={() => {
            onChange("");
            setQuery("");
          }}
          className="text-xs text-sub"
        >
          바꾸기
        </button>
      </div>
    );
  }

  const q = query.trim();
  // 한 글자라도 쳐야 보여주고, 많아도 몇 개만
  const matches = q
    ? options.filter((o) => [o.name, ...o.aliases].some((n) => hangulIncludes(n, q))).slice(0, MAX_SHOWN)
    : [];
  const exact = options.some((o) => o.name === q);

  return (
    <div className="relative">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className="h-11 w-full rounded-xl border border-line bg-card px-3 text-sm"
      />
      {open && q && (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-line bg-card py-1 shadow-lg">
          {matches.map((o) => (
            <li key={o.name}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange(o.name)}
                className="w-full px-3 py-2.5 text-left text-sm hover:bg-chip"
              >
                {o.name}
                {o.aliases[0] && <span className="text-sub"> ({o.aliases[0]})</span>}
              </button>
            </li>
          ))}
          {q && !exact && (
            <li>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange(q)}
                className="w-full px-3 py-2.5 text-left text-sm text-sub hover:bg-chip"
              >
                목록에 없어요. &lsquo;{q}&rsquo;(으)로 쓰기
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
