"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { hangulIncludes } from "@/lib/hangul";
import type { Franchise } from "@/lib/types";
import { useInterests } from "./useInterests";

// 홈 장르 칸: 관심 장르만. 처음엔 고르게 한다
// 장르 이름으로 저장 (목록에 없는 장르도 직접 추가할 수 있게)
export function InterestGenres({ all }: { all: Franchise[] }) {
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

  if (ids === null) return <div className="h-10" />;
  const mine = ids;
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
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-bold">관심 장르</h2>
        {mine.length > 0 && (
          <button
            onClick={() => {
              setDraft(ids);
              setQ("");
              setEditing(true);
            }}
            className="text-xs text-sub"
          >
            편집
          </button>
        )}
      </div>
      {mine.length === 0 ? (
        <button
          onClick={() => {
            setDraft([]);
            setQ("");
            setEditing(true);
          }}
          className="h-11 w-full rounded border border-line text-sm"
        >
          관심 장르 선택
        </button>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {mine.map((name) => (
            <Link
              key={name}
              href={`/browse?f=${encodeURIComponent(name)}`}
              className="rounded bg-chip px-3 py-1.5 text-[13px]"
            >
              {name}
            </Link>
          ))}
        </div>
      )}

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
