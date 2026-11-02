"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { NamePicker, type NameOption } from "@/components/NamePicker";
import { Thumb } from "@/components/Thumb";
import { getFeed, toProduct, type ProductRow } from "@/lib/data";
import { hangulIncludes } from "@/lib/hangul";
import { uploadListingPhotos } from "@/lib/photos";
import { supabase } from "@/lib/supabase";
import { GOODS_TYPE_LABEL, type GoodsType, type Product } from "@/lib/types";
import { GenreRequest } from "./GenreRequest";

type Wish = {
  id: string;
  product_id: string | null;
  keyword: string;
  franchise: string;
};
type Franchise = { id: string; name: string; aliases: string[] };

const TYPES = Object.keys(GOODS_TYPE_LABEL) as GoodsType[];
const squash = (s: string) => s.replace(/\s+/g, "").toLowerCase();

// 위시 = 상품 단위. 장르 고르고 상품 이름을 치면 기존 상품부터 보여주고, 없으면 새로 등록
export function WishList({ userId }: { userId: string }) {
  const [franchises, setFranchises] = useState<Franchise[]>([]);
  const [characters, setCharacters] = useState<Record<string, NameOption[]>>(
    {},
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [selling, setSelling] = useState<Record<string, number>>({});
  const [waiting, setWaiting] = useState<Record<string, number>>({});
  const [franchise, setFranchise] = useState("");
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [character, setCharacter] = useState("");
  const [type, setType] = useState<GoodsType>("mascot");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadWishes() {
    const { data } = await supabase
      .from("wishes")
      .select("id, product_id, keyword, franchise")
      .order("created_at", { ascending: false })
      .returns<Wish[]>();
    setWishes(data ?? []);
  }

  async function loadProducts() {
    const { data } = await supabase
      .from("products")
      .select("*")
      .returns<ProductRow[]>();
    const list = (data ?? []).map(toProduct);
    setProducts(list);
    const { data: counts } = await supabase.rpc("product_wish_counts", {
      p_ids: list.map((p) => p.id),
    });
    setWaiting(
      Object.fromEntries(
        (counts ?? []).map((c: { product_id: string; n: number }) => [
          c.product_id,
          Number(c.n),
        ]),
      ),
    );
  }

  useEffect(() => {
    loadWishes();
    loadProducts();
    supabase
      .from("franchises")
      .select("id, name, aliases")
      .order("name")
      .returns<Franchise[]>()
      .then(({ data }) => setFranchises(data ?? []));
    supabase
      .from("characters")
      .select("franchise_id, name, aliases")
      .then(({ data }) => {
        const byFranchise: Record<string, NameOption[]> = {};
        for (const c of data ?? [])
          (byFranchise[c.franchise_id] ??= []).push({
            name: c.name,
            aliases: c.aliases ?? [],
          });
        setCharacters(byFranchise);
      });
    getFeed({ limit: 500 }).then((items) => {
      const n: Record<string, number> = {};
      for (const { listing } of items)
        if (listing.productId)
          n[listing.productId] = (n[listing.productId] ?? 0) + 1;
      setSelling(n);
    });
  }, []);

  const f = franchises.find((x) => x.name === franchise);
  const q = name.trim();
  const candidates =
    f && q
      ? products
          .filter(
            (p) =>
              p.franchiseId === f.id &&
              !p.pending &&
              [p.name, ...(p.aliases ?? [])].some((n) => hangulIncludes(n, q)),
          )
          .slice(0, 8)
      : [];
  const exact = candidates.some((p) => squash(p.name) === squash(q));
  const wished = new Set(wishes.map((w) => w.product_id));

  async function refreshGenres(id?: string) {
    const { data, error } = await supabase.from("franchises").select("id, name, aliases").order("name").returns<Franchise[]>();
    if (error) { setError("장르 목록 조회 실패"); return; }
    setError("");
    setFranchises(data ?? []);
    const normalize = (value: string) => value.replace(/\s+/g, "").toLowerCase();
    const target = (data ?? []).find((genre) => id ? genre.id === id :
      [genre.name, ...(genre.aliases ?? [])].some((alias) => normalize(alias) === normalize(franchise)));
    if (target) { setFranchise(target.name); setCreating(false); }
  }

  async function wish(productId: string) {
    await supabase.from("wishes").insert({
      user_id: userId,
      product_id: productId,
      franchise,
      keyword: products.find((p) => p.id === productId)?.name ?? q,
    });
    await Promise.all([loadWishes(), loadProducts()]);
  }

  async function createAndWish() {
    if (!f) return;
    setBusy(true);
    setError("");
    let photoUrl: string | null = null;
    try {
      if (!photo) throw new Error("photo required");
      [photoUrl] = await uploadListingPhotos(userId, [photo]);
    } catch {
      setError("사진 업로드 실패");
      setBusy(false);
      return;
    }
    const { data, error } = await supabase
      .from("products")
      .insert({
        franchise_id: f.id,
        name: q,
        type,
        character: character || null,
        photo: photoUrl,
        created_by: userId,
        status: "pending",
      })
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      // 23505 = 같은 장르에 같은 이름(공백·대소문자 무시)
      setError(
        error?.code === "23505"
          ? "같은 이름의 상품이 이미 있거나 요청 중"
          : "등록 실패. 새로고침 후 다시",
      );
      return;
    }
    await wish(data.id);
    setCreating(false);
    setName("");
    setCharacter("");
    setPhoto(null);
  }

  async function remove(id: string) {
    await supabase.from("wishes").delete().eq("id", id);
    await Promise.all([loadWishes(), loadProducts()]);
  }

  const chip = (on: boolean) =>
    `shrink-0 rounded px-3 py-1.5 text-[13px] ${on ? "border border-ink font-bold" : "border border-line text-sub"}`;

  return (
    <>
      <section className="border-b-8 border-bg px-4 pt-2 pb-5 md:border-b md:border-line md:px-0">
        <NamePicker
          options={franchises.map((x) => ({
            name: x.name,
            aliases: x.aliases ?? [],
          }))}
          value={franchise}
          onChange={(v) => {
            setFranchise(v);
            setCreating(false);
          }}
          placeholder="장르"
        />
        {franchise && !f && (
          <GenreRequest key={`${userId}:${franchise}`} userId={userId} name={franchise} onSelect={refreshGenres} />
        )}
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setCreating(false);
          }}
          placeholder="상품 이름"
          disabled={!f}
          className="h-13 w-full border-b border-line bg-transparent text-[15px] outline-none placeholder:text-sub focus:border-ink disabled:opacity-40"
        />

        {candidates.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-3 border-b border-line py-2.5"
          >
            <Thumb
              src={p.photo}
              type={p.type}
              className="size-11 shrink-0 rounded"
            />
            <Link href={`/products/${p.id}`} className="min-w-0 grow">
              <span className="block truncate text-sm">{p.name}</span>
              <span className="text-xs text-sub">
                {GOODS_TYPE_LABEL[p.type]}
                {waiting[p.id] ? ` · ${waiting[p.id]}명이 찾는 중` : ""}
              </span>
            </Link>
            <button
              type="button"
              disabled={wished.has(p.id)}
              onClick={() => wish(p.id)}
              className={chip(wished.has(p.id))}
            >
              {wished.has(p.id) ? "위시 ✓" : "위시"}
            </button>
          </div>
        ))}

        {f && q && !exact && !creating && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="mt-3 w-full rounded border border-dashed border-line py-3 text-sm"
          >
            &lsquo;{q}&rsquo; 상품 등록 요청
          </button>
        )}

        {creating && (
          <div className="mt-2">
            <NamePicker
              options={(f && characters[f.id]) || []}
              value={character}
              onChange={setCharacter}
              placeholder="캐릭터 (선택)"
            />
            <div className="flex gap-1.5 overflow-x-auto border-b border-line py-3">
              {TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={chip(t === type)}
                >
                  {GOODS_TYPE_LABEL[t]}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center justify-between border-b border-line py-3.5 text-[15px]">
              <span>사진</span>
              <span className="text-sm text-sub">
                {photo ? photo.name.slice(0, 16) : "선택 ›"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
              />
            </label>
            <button
              type="button"
              disabled={busy || !photo}
              onClick={createAndWish}
              className="mt-4 h-11 w-full rounded bg-accent text-sm font-bold text-white disabled:bg-line disabled:text-sub"
            >
              등록 요청하고 위시
            </button>
          </div>
        )}
        {error && (
          <p className="mt-2 text-center text-xs text-point">{error}</p>
        )}
      </section>

      <div className="px-4 md:px-0">
        {wishes.length === 0 && (
          <p className="py-12 text-center text-sm text-sub">위시 없음</p>
        )}
        {wishes.map((w) => {
          const p = products.find((x) => x.id === w.product_id);
          return (
            <div
              key={w.id}
              className="flex items-center gap-3 border-b border-line py-3 last:border-b-0"
            >
              <Thumb
                src={p?.photo}
                type={p?.type}
                className="size-14 shrink-0 rounded"
              />
              <Link
                href={
                  p
                    ? `/products/${p.id}`
                    : `/search?q=${encodeURIComponent(w.keyword)}`
                }
                className="flex min-w-0 grow flex-col gap-0.5"
              >
                <span className="truncate text-[15px]">
                  {p?.name ?? w.keyword}
                </span>
                <span className="text-xs text-sub">
                  {p?.pending ? (
                    "검토 중"
                  ) : p && selling[p.id] ? (
                    <span className="font-bold text-point">
                      판매 중 {selling[p.id]}
                    </span>
                  ) : (
                    "판매 중 없음"
                  )}
                  {p && waiting[p.id] ? ` · ${waiting[p.id]}명이 찾는 중` : ""}
                </span>
              </Link>
              <button
                onClick={() => remove(w.id)}
                aria-label="위시 삭제"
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
