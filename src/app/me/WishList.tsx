"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { NamePicker, type NameOption } from "@/components/NamePicker";
import { getFeed, type FeedItem } from "@/lib/data";
import { supabase } from "@/lib/supabase";

type Wish = {
  id: string;
  franchise: string;
  keyword: string;
  product_id: string | null;
};

const matches = (w: Wish, { listing, name }: FeedItem) =>
  (w.product_id !== null && w.product_id === listing.productId) ||
  ((listing.franchiseName === w.franchise ||
    listing.setFranchises.includes(w.franchise)) &&
    w.keyword
      .toLowerCase()
      .split(/\s+/)
      .every((word) => name.toLowerCase().includes(word)));

// 찾는 굿즈: 장르 + 키워드. 맞는 매물이 올라오면 알림(DB 트리거)
export function WishList({ userId }: { userId: string }) {
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [franchises, setFranchises] = useState<NameOption[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [franchise, setFranchise] = useState("");
  const [keyword, setKeyword] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const { data } = await supabase
      .from("wishes")
      .select("id, franchise, keyword, product_id")
      .order("created_at", { ascending: false })
      .returns<Wish[]>();
    setWishes(data ?? []);
  }

  useEffect(() => {
    load();
    supabase
      .from("franchises")
      .select("name, aliases")
      .order("name")
      .then(({ data }) =>
        setFranchises(
          (data ?? []).map((f) => ({ name: f.name, aliases: f.aliases ?? [] })),
        ),
      );
    getFeed({ limit: 500 }).then(setFeed);
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const { error } = await supabase
      .from("wishes")
      .insert({ user_id: userId, franchise, keyword: keyword.trim() });
    if (error) {
      setError("이미 있는 위시");
      return;
    }
    setKeyword("");
    load();
  }

  async function remove(id: string) {
    await supabase.from("wishes").delete().eq("id", id);
    setWishes((prev) => prev.filter((w) => w.id !== id));
  }

  return (
    <>
      <form
        onSubmit={add}
        className="border-b-8 border-bg px-4 pt-2 pb-5 md:border-b md:border-line md:px-0"
      >
        <NamePicker
          options={franchises}
          value={franchise}
          onChange={setFranchise}
          placeholder="장르"
        />
        <input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="찾는 굿즈"
          className="h-13 w-full border-b border-line bg-transparent text-[15px] outline-none placeholder:text-sub focus:border-ink"
        />
        <button
          disabled={!franchise || !keyword.trim()}
          className="mt-4 h-11 w-full rounded bg-accent text-sm font-bold text-white disabled:bg-line disabled:text-sub"
        >
          추가
        </button>
        {error && (
          <p className="mt-2 text-center text-xs text-point">{error}</p>
        )}
      </form>

      <div className="px-4 md:px-0">
        {wishes.length === 0 && (
          <p className="py-12 text-center text-sm text-sub">위시 없음</p>
        )}
        {wishes.map((w) => {
          const count = feed.filter((item) => matches(w, item)).length;
          return (
            <div
              key={w.id}
              className="flex items-center gap-3 border-b border-line py-3.5 last:border-b-0"
            >
              <Link
                href={`/search?q=${encodeURIComponent(w.keyword)}`}
                className="flex min-w-0 grow flex-col gap-0.5"
              >
                <span className="truncate text-[15px]">{w.keyword}</span>
                <span className="text-xs text-sub">
                  {w.franchise}
                  {count > 0 ? (
                    <span className="ml-1.5 font-bold text-point">
                      판매 중 {count}
                    </span>
                  ) : (
                    " · 판매 중 없음"
                  )}
                </span>
              </Link>
              <button
                onClick={() => remove(w.id)}
                aria-label={`${w.keyword} 삭제`}
                className="px-1 text-sub"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
