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
    return (
      <div className="flex h-13 items-center gap-3 border-b border-line text-[15px]">
        <span className="w-10 shrink-0 text-sm text-sub">
          {placeholder.replace(" (선택)", "")}
        </span>
        <span className="grow">{value}</span>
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
    ? options
        .filter((o) => [o.name, ...o.aliases].some((n) => hangulIncludes(n, q)))
        .slice(0, MAX_SHOWN)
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
        className="h-13 w-full border-b border-line bg-transparent text-[15px] outline-none placeholder:text-sub focus:border-ink"
      />
      {open && q && (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded border border-line bg-card py-1 shadow-lg">
          {matches.map((o) => (
            <li key={o.name}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange(o.name)}
                className="w-full px-3 py-2.5 text-left text-sm hover:bg-chip"
              >
                {o.name}
                {/* 별명으로 찾았을 때만 어떤 별명이 맞았는지 */}
                {!hangulIncludes(o.name, q) && (
                  <span className="text-sub">
                    {" "}
                    · {o.aliases.find((n) => hangulIncludes(n, q))}
                  </span>
                )}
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
                &lsquo;{q}&rsquo; 직접 입력
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

// 자유롭게 쓰되, 비슷한 기존 이름이 아래에 뜨면 눌러서 그대로 쓰는 칸
export function SuggestInput({
  suggestions,
  value,
  onChange,
  placeholder,
}: {
  suggestions: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const q = value.trim();
  const matches = q
    ? suggestions
        .filter((s) => s !== q && hangulIncludes(s, q))
        .slice(0, MAX_SHOWN)
    : [];

  return (
    <div className="relative">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className="h-13 w-full border-b border-line bg-transparent text-[15px] outline-none placeholder:text-sub focus:border-ink"
      />
      {open && matches.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full rounded border border-line bg-card py-1 shadow-lg">
          <li className="px-3 pt-1 pb-0.5 text-[11px] text-sub">
            이미 올라온 이름
          </li>
          {matches.map((s) => (
            <li key={s}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(s);
                  setOpen(false);
                }}
                className="w-full px-3 py-2.5 text-left text-sm hover:bg-chip"
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
