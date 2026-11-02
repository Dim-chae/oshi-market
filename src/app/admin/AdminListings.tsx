"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { GOODS_TYPE_LABEL, type GoodsType } from "@/lib/types";

type Row = {
  id: string; name: string; nickname: string; status: string; removed_at: string | null;
  product_id: string | null; franchise_name: string; character: string | null; goods_type: GoodsType;
  is_set: boolean; set_franchises: string[]; set_characters: string[];
};
type Genre = { id: string; name: string };
type Character = { franchise_id: string; name: string };
type Product = { id: string; name: string; franchise_id: string; status: string };
const input = "min-h-11 w-full border-b border-line bg-transparent text-sm focus-visible:outline-2 disabled:opacity-40";

export function AdminListings() {
  const [query, setQuery] = useState("");
  const [removed, setRemoved] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [applied, setApplied] = useState({ query: "", removed: false });
  const load = useCallback(async () => {
    const [list, g, c, p] = await Promise.all([
      supabase.rpc("admin_listings", { p_query: applied.query, p_removed: applied.removed }),
      supabase.from("franchises").select("id, name").order("name"),
      supabase.from("characters").select("franchise_id, name").order("name"),
      supabase.from("products").select("id, name, franchise_id, status").eq("status", "approved").order("name"),
    ]);
    if (list.error || g.error || c.error || p.error) setError("판매글 조회 실패 · 다시 조회");
    else { setRows(list.data ?? []); setGenres(g.data ?? []); setCharacters(c.data ?? []); setProducts(p.data ?? []); setError(""); }
    setLoading(false);
  }, [applied]);
  useEffect(() => { void load(); }, [load]);
  return <section aria-label="판매글 관리" className="px-4 py-4 md:px-0">
    <h2 className="text-base font-bold">판매글 관리</h2>
    <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setSelected(null); setLoading(true); setApplied({ query: query.trim(), removed }); }}>
      <label className="min-w-0 grow text-sm">상품명·판매자·판매글 번호<input value={query} onChange={(e) => setQuery(e.target.value)} className={input} /></label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={removed} onChange={(e) => setRemoved(e.target.checked)} />삭제된 판매글</label>
      <button disabled={loading} className="min-h-11 rounded bg-accent px-4 text-sm font-bold text-white disabled:opacity-40">조회</button>
    </form>
    <p className="mt-2 text-xs text-sub">최신 100건 · 검색으로 범위 선택</p>
    {loading && <p role="status" className="py-6 text-sm">불러오는 중</p>}
    {error && <p role="alert" className="py-4 text-sm text-point">{error}</p>}
    {!loading && !error && rows.length === 0 && <p className="py-8 text-sm">판매글 없음</p>}
    {!loading && !error && rows.map((row) => <article key={row.id} className="border-b border-line py-4">
      <h3 className="break-words text-sm font-bold"><Link href={`/listings/${row.id}`} target="_blank" rel="noreferrer" className="underline">{row.name}</Link></h3>
      <p className="mt-1 break-words text-sm text-sub">{row.nickname} · {row.franchise_name} · {GOODS_TYPE_LABEL[row.goods_type]}{row.removed_at ? " · 운영 삭제" : ""}</p>
      {!row.removed_at && <button onClick={() => setSelected(selected === row.id ? null : row.id)} aria-expanded={selected === row.id} className="mt-2 min-h-11 px-2 text-sm underline">{selected === row.id ? "관리 닫기" : "판매글 관리 열기"}</button>}
      {selected === row.id && !row.removed_at && <ListingReview row={row} genres={genres} characters={characters} products={products} onDone={async () => { setSelected(null); await load(); }} />}
    </article>)}
  </section>;
}

function ListingReview({ row, genres, characters, products, onDone }: {
  row: Row; genres: Genre[]; characters: Character[]; products: Product[]; onDone: () => Promise<void>;
}) {
  const [genre, setGenre] = useState(row.franchise_name);
  const [character, setCharacter] = useState(row.character ?? "");
  const [type, setType] = useState(row.goods_type);
  const [product, setProduct] = useState(row.product_id ?? "");
  const [setGenres, setSetGenres] = useState(row.set_franchises ?? []);
  const [setCharacters, setSetCharacters] = useState(row.set_characters ?? []);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const genreId = genres.find((g) => g.name === genre)?.id;
  const allowedCharacters = characters.filter((c) => row.is_set ? genres.some((g) => g.id === c.franchise_id && setGenres.includes(g.name)) : c.franchise_id === genreId);
  async function submit(action: "classify" | "remove") {
    if (running.current || !reason.trim()) return;
    if (!window.confirm(action === "remove" ? "판매글 삭제 및 사유 알림?" : "판매글 분류 변경 및 사유 알림?")) return;
    running.current = true; setBusy(true); setError("");
    try {
      const { error } = await supabase.rpc("moderate_listing", {
        p_id: row.id, p_action: action, p_reason: reason.trim(), p_product_id: product || null,
        p_franchise_name: genre, p_character: character || null, p_goods_type: type,
        p_set_franchises: setGenres, p_set_characters: setCharacters,
      });
      if (error) setError("처리 실패 · 분류 확인 후 재시도");
      else await onDone();
    } catch { setError("처리 실패 · 다시 시도"); }
    finally { running.current = false; setBusy(false); }
  }
  return <fieldset disabled={busy} className="mt-4 space-y-4">
    <legend className="text-sm font-bold">분류 수정</legend>
    {row.is_set ? <>
      <fieldset><legend className="mb-2 text-sm">세트 장르</legend>{genres.map((g) => <label key={g.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={setGenres.includes(g.name)} onChange={(e) => { setSetGenres(e.target.checked ? [...setGenres, g.name] : setGenres.filter((n) => n !== g.name)); setSetCharacters([]); }} />{g.name}</label>)}</fieldset>
      <fieldset><legend className="text-sm">세트 캐릭터</legend>{allowedCharacters.map((c) => <label key={`${c.franchise_id}:${c.name}`} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={setCharacters.includes(c.name)} onChange={(e) => setSetCharacters(e.target.checked ? [...setCharacters, c.name] : setCharacters.filter((n) => n !== c.name))} />{c.name}</label>)}</fieldset>
    </> : <>
      <label className="block text-sm">장르<select aria-label="분류 장르" value={genre} onChange={(e) => { setGenre(e.target.value); setCharacter(""); setProduct(""); }} className={input}>
        {!genres.some((g) => g.name === genre) && <option value={genre}>{genre}</option>}{genres.map((g) => <option key={g.id}>{g.name}</option>)}
      </select></label>
      <label className="block text-sm">카탈로그 상품<select value={product} onChange={(e) => setProduct(e.target.value)} className={input}>
        <option value="">자유 매물</option>{products.filter((p) => p.franchise_id === genreId || p.id === product).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      {product ? <p className="text-xs text-sub">캐릭터·종류는 선택한 상품 기준</p> : <label className="block text-sm">캐릭터<select value={character} onChange={(e) => setCharacter(e.target.value)} className={input}>
        <option value="">없음</option>{character && !allowedCharacters.some((c) => c.name === character) && <option>{character}</option>}{allowedCharacters.map((c) => <option key={c.name}>{c.name}</option>)}
      </select></label>}
    </>}
    {(!product || row.is_set) && <label className="block text-sm">종류<select value={type} onChange={(e) => setType(e.target.value as GoodsType)} className={input}>{Object.entries(GOODS_TYPE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
    <label className="block text-sm font-bold">처리 사유<textarea maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} className={`${input} mt-2 min-h-24 py-2 font-normal`} /></label>
    <p className="text-xs text-sub">판매자에게 사유 알림 · 삭제 시 공개·구매 차단, 주문 이력 보존</p>
    {error && <p role="alert" className="text-sm text-point">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <button disabled={busy || !reason.trim() || (row.is_set && !setGenres.length)} onClick={() => submit("classify")} className="min-h-11 flex-1 rounded bg-accent px-3 text-sm font-bold text-white disabled:opacity-40">분류 변경</button>
      <button disabled={busy || !reason.trim()} onClick={() => submit("remove")} className="min-h-11 flex-1 rounded border border-line px-3 text-sm disabled:opacity-40">판매글 삭제</button>
    </div>
  </fieldset>;
}
