"use client";

import { useEffect, useRef, useState } from "react";
import { uploadListingPhotos } from "@/lib/photos";
import { supabase } from "@/lib/supabase";
import { GOODS_TYPE_LABEL, type GoodsType } from "@/lib/types";

export function AdminCatalogCreate({ userId, genres, onDone }: {
  userId: string;
  genres: Record<string, string>;
  onDone: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [genre, setGenre] = useState("");
  const [character, setCharacter] = useState("");
  const [type, setType] = useState<GoodsType>("plush");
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
    if (running.current || !name.trim() || !genres[genre] || !file || !permission) return;
    running.current = true;
    setBusy(true); setError(""); setDone(false);
    try {
      let photo = uploaded;
      if (!photo) {
        try {
          [photo] = await uploadListingPhotos(userId, [file]);
          setUploaded(photo);
        } catch { setError("사진 업로드 실패 · 다시 시도"); return; }
      }
      const result = await supabase.from("products").insert({
        name: name.trim(), franchise_id: genre, character: character.trim() || null,
        type, photo, created_by: userId, status: "pending",
      });
      if (result.error) {
        setError(result.error.code === "23505" ? "같은 이름의 상품 존재 · 기존 상품 확인" : "저장 실패 · 다시 시도");
        return;
      }
      setName(""); setCharacter(""); setFile(undefined); setPreview(""); setUploaded(""); setPermission(false);
      if (fileInput.current) fileInput.current.value = "";
      setDone(true);
      await onDone();
    } catch { setError("저장 실패 · 다시 시도"); }
    finally { running.current = false; setBusy(false); }
  }

  const field = "mt-1 min-h-11 w-full border-b border-line bg-transparent text-sm outline-none focus:border-ink";
  return <section aria-label="카탈로그 추가" className="border-b border-line px-4 py-4 md:px-0">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 text-sm font-bold underline">카탈로그 추가</button>
    {open && <form onSubmit={submit} className="mt-3">
      <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
        <legend className="mb-3 text-sm font-bold">대표사진 준비 상품</legend>
        <label className="block text-sm">정식 상품명<input required value={name} onChange={(e) => setName(e.target.value)} className={field} /></label>
        <label className="block text-sm">상품 장르<select required value={genre} onChange={(e) => setGenre(e.target.value)} className={field}>
          <option value="">선택</option>{Object.entries(genres).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="block text-sm">상품 캐릭터 (선택)<input value={character} onChange={(e) => setCharacter(e.target.value)} className={field} /></label>
        <label className="block text-sm">상품 종류<select value={type} onChange={(e) => setType(e.target.value as GoodsType)} className={field}>
          {Object.entries(GOODS_TYPE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label className="block text-sm">카탈로그 대표사진<input ref={fileInput} required type="file" accept="image/*" onChange={(e) => {
          const selected = e.target.files?.[0];
          setFile(selected); setPreview(selected ? URL.createObjectURL(selected) : "");
          setUploaded(""); setPermission(false); setDone(false);
        }} className="mt-2 block w-full min-w-0 text-sm" /></label>
        {preview && <div className="flex aspect-square w-32 items-center justify-center bg-chip">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="대표사진 미리보기" className="size-full object-contain" />
        </div>}
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={permission} onChange={(e) => setPermission(e.target.checked)} />대표사진 사용 권한 확인</label>
        <button disabled={busy || !name.trim() || !genres[genre] || !file || !permission} className="min-h-11 w-full rounded bg-accent px-4 text-sm font-bold text-white disabled:opacity-40">{busy ? "저장 중…" : "검토 목록에 추가"}</button>
      </fieldset>
      {error && <p role="alert" className="mt-3 text-sm text-point">{error}</p>}
      {done && <p role="status" className="mt-3 text-sm">추가 완료 · 아래 목록에서 승인</p>}
    </form>}
  </section>;
}
