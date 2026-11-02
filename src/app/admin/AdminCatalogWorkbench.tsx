"use client";

import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {AdminCatalogCreate} from "./AdminCatalogCreate";
import {Thumb} from "@/components/Thumb";
import {supabase} from "@/lib/supabase";
import {isCatalogReady} from "@/lib/catalog";
import {hangulIncludes} from "@/lib/hangul";
import {CATALOG_STARTERS} from "@/lib/catalog-starters";
import {won} from "@/lib/format";
import {GOODS_TYPE_LABEL,type GoodsType,type Product} from "@/lib/types";

type Candidate={id:string;title:string;franchise_name:string;character:string|null;goods_type:GoodsType;photos:string[];price:number;nickname:string;version:string};
const field="min-h-11 w-full rounded border border-line bg-card px-3 text-sm focus-visible:outline-2";

export function AdminCatalogWorkbench({userId,genres,products,onDone,onReview}: {
 userId:string;genres:Record<string,string>;products:Product[];onDone:()=>Promise<void>;onReview:()=>void;
}) {
 const [rows,setRows]=useState<Candidate[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [done,setDone]=useState("");
 const [query,setQuery]=useState("");
 const [target,setTarget]=useState("");
 const [seed,setSeed]=useState<Partial<Product>>();
 const [revision,setRevision]=useState(0);
 const [selected,setSelected]=useState<string[]>([]);
 const [reason,setReason]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [stale,setStale]=useState(false);
 const running=useRef(false);
 const selectedProduct=products.find(p=>p.id===target);
 const ready=selectedProduct && isCatalogReady(selectedProduct);
 const load=useCallback((search="")=>Promise.resolve(supabase.rpc("catalog_candidates",{p_query:search})).then(result=>{
  if(result.error)setError("미연결 매물 조회 실패 · 다시 조회");
  else {setRows(result.data ?? []);setSelected([]);setConfirmed(false);setStale(false);setError("");}
  setLoading(false);
 }).catch(()=>{setError("미연결 매물 조회 실패 · 다시 조회");setLoading(false);}),[]);
 useEffect(()=>{void load();},[load]);
 const visible=rows.filter(row=>!query.trim() || [row.title,row.franchise_name,row.character??""].some(s=>hangulIncludes(s,query.trim())))
  .filter(row=>!selectedProduct || (row.franchise_name===genres[selectedProduct.franchiseId] && row.goods_type===selectedProduct.type && (!row.character || row.character===selectedProduct.character)));
 const picked=rows.filter(row=>selected.includes(row.id));

 async function link(){
  if(running.current || stale || !ready || !picked.length || !reason.trim() || !confirmed)return;
  running.current=true;setBusy(true);setError("");setDone("");
  try{
   const {data,error:failure}=await supabase.rpc("link_catalog_listings",{
    p_product:target,p_selection:picked.map(({id,version})=>({id,version})),p_reason:reason.trim(),
   });
   if(failure){const changed=failure.message.includes("listing changed");setStale(changed);setError(changed?"매물 변경 감지 · 다시 조회 후 선택":"연결 실패 · 선택 매물 확인 후 다시 시도");return;}
   setDone(`${data}개 매물 연결 완료`);setSelected([]);setConfirmed(false);setReason("");
   await load(query.trim());await onDone();
  }catch{setError("연결 실패 · 다시 시도");}
  finally{running.current=false;setBusy(false);}
 }

 return <section aria-label="카탈로그 관리" className="px-4 py-5 md:px-0">
  <div className="flex flex-wrap items-baseline justify-between gap-3">
   <h2 className="text-lg font-bold">카탈로그 관리</h2>
   <button onClick={onReview} className="min-h-11 text-sm underline">등록 요청 검토</button>
  </div>
  <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
   <label className="text-sm">상품 선택<select aria-label="관리할 상품" value={target} disabled={busy} onChange={e=>{setTarget(e.target.value);setSeed(undefined);setSelected([]);setConfirmed(false);setDone("");}} className={`mt-2 ${field}`}>
    <option value="">새 상품</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}{p.pending?" · 검토 중":!p.photo?.trim()?" · 대표사진 없음":""}</option>)}
   </select></label>
   {selectedProduct && <Link href={`/products/${selectedProduct.id}`} className="flex min-h-11 items-center text-sm underline md:self-end">상품 페이지</Link>}
  </div>
  {!selectedProduct && <details className="mt-4 border-y border-line py-2">
   <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">확인된 상품 정보 · PUN. 마스코트 5종</summary>
   <div className="divide-y divide-line">{CATALOG_STARTERS.map(p=><div key={p.catalogCode} className="flex items-center justify-between gap-3 py-2">
    <div className="min-w-0"><p className="text-sm">{p.name}</p><a href={p.sourceUrl} target="_blank" rel="noreferrer" className="text-xs text-ink/70 underline">공식 상품 정보</a></div>
    <button className="min-h-11 shrink-0 rounded border border-line px-3 text-sm" onClick={()=>{setSeed(p);setRevision(v=>v+1);}}>정보 불러오기<span className="sr-only"> · {p.character}</span></button>
   </div>)}</div>
  </details>}
  <AdminCatalogCreate key={`${target}-${revision}`} userId={userId} genres={genres} product={selectedProduct} seed={seed} initiallyOpen={!!seed} onDone={onDone} />

  <div className="mt-8 flex flex-wrap items-baseline justify-between gap-2">
   <h3 className="text-base font-bold">미연결 매물</h3><button disabled={loading || busy} onClick={()=>{setLoading(true);void load(query.trim());}} className="min-h-11 text-sm underline disabled:opacity-40">다시 조회</button>
  </div>
  <form className="mt-2 flex items-end gap-2" onSubmit={e=>{e.preventDefault();setLoading(true);void load(query.trim());}}>
   <label className="block min-w-0 grow text-sm">매물 검색<input value={query} onChange={e=>{setQuery(e.target.value);setSelected([]);setConfirmed(false);}} className={`mt-2 ${field}`} /></label>
   <button disabled={loading || busy} className="min-h-11 shrink-0 rounded border border-ink px-4 text-sm disabled:opacity-40">검색</button>
  </form>
  <p className="my-3 text-xs text-ink/70">최신 100건 · 단일 상품 · {visible.length}개 표시</p>
  {selectedProduct && <p className="mb-3 text-sm">연결 대상: <strong>{selectedProduct.name}</strong>{!ready && <span className="ml-2 text-point">대표사진 등록·승인 필요</span>}</p>}
  {loading ? <p role="status" className="py-8 text-sm">조회 중</p> : <ul className="divide-y divide-line border-y border-line">
   {visible.map(row=><li key={row.id} className="flex items-start gap-3 py-4">
    <input aria-label={`${row.title} 선택`} type="checkbox" disabled={busy || !ready || (!selected.includes(row.id)&&selected.length>=50)} checked={selected.includes(row.id)} onChange={e=>{setSelected(old=>e.target.checked?[...old,row.id]:old.filter(id=>id!==row.id));setConfirmed(false);}} className="mt-2 size-4 shrink-0 accent-ink" />
    <Link href={`/listings/${row.id}`} target="_blank" className="flex min-w-0 grow items-start gap-3 rounded focus-visible:outline-2">
     <Thumb src={row.photos?.[0]} type={row.goods_type} alt={`${row.title} 실물사진`} className="size-16 shrink-0 rounded" />
     <div className="min-w-0"><p className="break-words text-sm font-medium">{row.title}</p><p className="mt-1 text-xs text-ink/70">{[row.franchise_name,row.character,GOODS_TYPE_LABEL[row.goods_type]].filter(Boolean).join(" · ")}</p><p className="mt-1 text-xs">{row.nickname} · {won(row.price)}</p></div>
    </Link>
   </li>)}
   {!visible.length && <li className="py-8 text-center text-sm text-ink/70">미연결 매물 없음</li>}
  </ul>}
  {picked.length>0 && <fieldset disabled={busy} className="mt-5 space-y-3">
   <legend className="mb-3 text-sm font-bold">선택 {picked.length}개 · {selectedProduct?.name}</legend>
   <label className="block text-sm">연결 사유<textarea required maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)} className={`mt-2 min-h-20 py-2 ${field}`} /></label>
   <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="size-4 shrink-0 accent-ink" />실물·크기·버전이 같은 상품임을 확인</label>
   <button disabled={busy || stale || !confirmed || !reason.trim()} onClick={()=>void link()} className="min-h-11 w-full rounded bg-accent px-4 text-sm font-bold text-white disabled:opacity-40">{busy?"연결 중…":`${picked.length}개 매물 연결`}</button>
  </fieldset>}
  {error && <p role="alert" className="mt-3 text-sm text-point">{error}</p>}
  {done && <p role="status" className="mt-3 text-sm">{done}</p>}
 </section>;
}
