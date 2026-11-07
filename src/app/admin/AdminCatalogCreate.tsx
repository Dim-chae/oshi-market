"use client";

import { displayPhotoUrl } from "@/lib/dev-supabase";
import { useEffect, useRef, useState } from "react";
import { uploadListingPhotos } from "@/lib/photos";
import { supabase } from "@/lib/supabase";
import { GOODS_TYPE_LABEL, type GoodsType, type Product } from "@/lib/types";

export function AdminCatalogCreate({ userId, genres, onDone, product, seed, initiallyOpen=false }: {
  userId: string;
  genres: Record<string, string>;
  onDone: () => Promise<void>;
  product?: Product;
  seed?: Partial<Product>;
  initiallyOpen?: boolean;
}) {
  const value=product ?? seed;
  const [open, setOpen] = useState(initiallyOpen);
  const [name, setName] = useState(value?.name ?? "");
  const [genre, setGenre] = useState(value?.franchiseId ?? "");
  const [character, setCharacter] = useState(value?.character ?? "");
  const [type, setType] = useState<GoodsType>(value?.type ?? "plush");
  const [series,setSeries] = useState(value?.series ?? "");
  const [code,setCode] = useState(value?.catalogCode ?? "");
  const [original,setOriginal] = useState(value?.originalName ?? "");
  const [variant,setVariant] = useState(value?.variant ?? "");
  const [source,setSource] = useState(value?.sourceUrl ?? "");
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [uploaded, setUploaded] = useState("");
  const [permission, setPermission] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const running = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
  }, [preview]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (running.current || !name.trim() || !genres[genre] || !(file || product?.photo) || (file && !permission) || (!product && !permission)) return;
    running.current = true;
    setBusy(true); setError(""); setDone(false);
    try {
      let photo = uploaded || (!file ? product?.photo : undefined);
      if (!photo) {
        try {
          [photo] = await uploadListingPhotos(userId, [file!]);
          setUploaded(photo);
        } catch { setError("사진 업로드 실패 · 다시 시도"); return; }
      }
      const result = await supabase.rpc("save_catalog_product", {
        p_id:product?.id ?? null,p_name:name.trim(),p_franchise:genre,p_character:character.trim(),
        p_type:type,p_photo:photo,p_series:series,p_code:code,p_original:original,p_variant:variant,p_source:source,p_image_confirmed:permission,
      });
      if (result.error) {
        setError(result.error.code === "23505" ? "같은 이름·상품코드 존재 · 기존 상품 확인" : result.error.message.includes("linked classification") ? "연결된 매물 존재 · 장르·캐릭터·종류 변경 불가" : "저장 실패 · 다시 시도");
        return;
      }
      if(!product){setName("");setCharacter("");setSeries("");setCode("");setOriginal("");setVariant("");setSource("");setFile(undefined);setPreview("");setUploaded("");setPermission(false);}
      if (fileInput.current) fileInput.current.value = "";
      setDone(true);
      await onDone();
    } catch { setError("저장 실패 · 다시 시도"); }
    finally { running.current = false; setBusy(false); }
  }

  const field = "mt-1 min-h-11 w-full border-b border-line bg-transparent text-sm outline-none focus:border-ink";
  return <section aria-label={product?"카탈로그 수정":"카탈로그 추가"} className="border-b border-line px-4 py-4 md:px-0">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 text-sm font-bold underline">{product?"상품 정보 수정":"카탈로그 추가"}</button>
    {open && <form onSubmit={submit} className="mt-3">
      <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
        <legend className="mb-3 text-sm font-bold">대표사진 준비 상품</legend>
        <label className="block text-sm">정식 상품명<input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className={field} /></label>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm">상품코드 (선택)<input maxLength={64} value={code} onChange={e=>setCode(e.target.value)} className={field} /></label>
          <label className="block text-sm">시리즈 (선택)<input maxLength={100} value={series} onChange={e=>setSeries(e.target.value)} className={field} /></label>
          <label className="block text-sm">원문 상품명 (선택)<input maxLength={200} value={original} onChange={e=>setOriginal(e.target.value)} className={field} /></label>
          <label className="block text-sm">크기·색상·버전 (선택)<input maxLength={100} value={variant} onChange={e=>setVariant(e.target.value)} className={field} /></label>
        </div>
        <label className="block text-sm">출처 URL (선택)<input type="url" pattern="https://.*" maxLength={2000} value={source} onChange={e=>setSource(e.target.value)} className={field} /></label>
        <label className="block text-sm">상품 장르<select required value={genre} onChange={(e) => setGenre(e.target.value)} className={field}>
          <option value="">선택</option>{Object.entries(genres).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="block text-sm">상품 캐릭터 (선택)<input value={character} onChange={(e) => setCharacter(e.target.value)} className={field} /></label>
        <label className="block text-sm">상품 종류<select value={type} onChange={(e) => setType(e.target.value as GoodsType)} className={field}>
          {Object.entries(GOODS_TYPE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="block text-sm">카탈로그 대표사진<input ref={fileInput} required={!product?.photo} type="file" accept="image/*" onChange={(e) => {
          const selected = e.target.files?.[0];
          setFile(selected); setPreview(selected ? URL.createObjectURL(selected) : "");
          setUploaded(""); setPermission(false); setDone(false);
        }} className="mt-2 block w-full min-w-0 text-sm" /></label>
        {(preview || product?.photo) && <div className="flex aspect-square w-32 items-center justify-center bg-chip">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={displayPhotoUrl(preview || product?.photo)} alt="대표사진 미리보기" className="size-full object-contain" />
        </div>}
        {(!product || file) && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={permission} onChange={(e) => setPermission(e.target.checked)} />대표사진 사용 권한 확인</label>}
        <button disabled={busy || !name.trim() || !genres[genre] || !(file || product?.photo) || ((!!file || !product) && !permission)} className="min-h-11 w-full rounded bg-accent px-4 text-sm font-bold text-white disabled:opacity-40">{busy ? "저장 중…" : product?"변경 저장":"검토 목록에 추가"}</button>
      </fieldset>
      {error && <p role="alert" className="mt-3 text-sm text-point">{error}</p>}
      {done && <p role="status" className="mt-3 text-sm">{product?"변경 저장 완료":"추가 완료 · 아래 목록에서 승인"}</p>}
    </form>}
  </section>;
}
