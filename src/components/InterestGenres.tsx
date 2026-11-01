"use client";

import { useEffect, useState } from "react";
import { hangulIncludes } from "@/lib/hangul";
import type { Franchise } from "@/lib/types";
import { useInterests } from "./useInterests";

// 홈 장르 칩: 전체 + 관심 장르. 편집 시트에서 고른다
// 장르 이름으로 저장 (목록에 없는 장르도 직접 추가할 수 있게)
export function InterestGenres({
  all,
  selected,
  onSelect,
}: {
  all: Franchise[];
  selected: string;
  onSelect: (name: string) => void;
}) {
  const [ids, saveIds] = useInterests();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [q, setQ] = useState("");

  // 처음 버전은 장르 id로 저장했었다 → 이름으로 바꿔 다시 저장
  useEffect(() => {
    if (ids?.some((x) => all.some((f) => f.id === x)))
      saveIds(ids.map((x) => all.find((f) => f.id === x)?.name ?? x));
  }, [ids, all, saveIds]);

  async function save() {
    setEditing(false);
    await saveIds(draft);
  }

  // 불러오는 동안에도 "전체" 칩은 보인다
  const mine = ids ?? [];
  const query = q.trim();
  // 목록 장르 + 직접 추가한 장르
  const options = [
    ...all.map((f) => f.name),
    ...draft.filter((n) => !all.some((f) => f.name === n)),
  ];
  const shown = query
    ? all
        .filter((f) =>
          [f.name, ...(f.aliases ?? [])].some((n) => hangulIncludes(n, query)),
        )
        .map((f) => f.name)
    : options;
  const toggle = (name: string) =>
    setDraft(
      draft.includes(name) ? draft.filter((x) => x !== name) : [...draft, name],
    );

  return (
    <>
      {/* 전체 · 관심 장르 칩 한 줄. 고르면 아래 피드가 그 장르만 */}
      <div className="flex gap-1.5 overflow-x-auto">
        {["", ...mine].map((name) => (
          <button
            key={name || "all"}
            type="button"
            onClick={() => onSelect(name)}
            className={`shrink-0 rounded px-3.5 py-1.5 text-[13px] ${
              name === selected ? "bg-ink font-bold text-white" : "bg-chip"
            }`}
          >
            {name || "전체"}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setDraft(mine);
            setQ("");
            setEditing(true);
          }}
          className="shrink-0 rounded border border-line px-3.5 py-1.5 text-[13px] text-sub"
        >
          {mine.length ? "편집" : "+ 관심 장르"}
        </button>
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
          onClick={() => setEditing(false)}
        >
          <div
            className="w-full max-w-[480px] rounded-t-lg bg-card p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-3 text-base font-bold">관심 장르</h2>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="장르 검색"
              className="mb-3 h-10 w-full rounded border border-line px-3 text-sm"
            />
            <div className="flex max-h-[45vh] flex-wrap gap-1.5 overflow-y-auto">
              {shown.map((name) => {
                const on = draft.includes(name);
                return (
                  <button
                    key={name}
                    onClick={() => toggle(name)}
                    className={`rounded px-3 py-1.5 text-[13px] ${on ? "bg-ink font-bold text-white" : "bg-chip"}`}
                  >
                    {name}
                  </button>
                );
              })}
              {query && !shown.includes(query) && !draft.includes(query) && (
                <button
                  onClick={() => {
                    setDraft([...draft, query]);
                    setQ("");
                  }}
                  className="rounded border border-dashed border-line px-3 py-1.5 text-[13px]"
                >
                  &lsquo;{query}&rsquo; 추가
                </button>
              )}
            </div>
            <button
              onClick={save}
              className="mt-4 h-12 w-full rounded bg-accent text-sm font-bold text-white"
            >
              완료
            </button>
          </div>
        </div>
      )}
    </>
  );
}
