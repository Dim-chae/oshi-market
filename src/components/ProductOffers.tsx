"use client";

import {useState} from "react";
import Link from "next/link";
import {GradeChips} from "./GradeChips";
import {Thumb} from "./Thumb";
import {VerifiedBadge} from "./VerifiedBadge";
import {compareOffers,offerShipping,offerShippingOptions,type OfferFilter,type OfferSort,type ProductOffer} from "@/lib/product-comparison";
import {won} from "@/lib/format";
import {SHIP_METHOD_LABEL} from "@/lib/types";
import { MetaLine } from "./MetaLine";

const filters: {value:OfferFilter;label:string}[] = [
 {value:"all",label:"전체"},{value:"sealed",label:"미개봉"},
 {value:"A",label:"개봉 A"},{value:"B",label:"개봉 B"},{value:"C",label:"개봉 C"},
];

export function ProductOffers({offers,sellHref}: {offers:ProductOffer[];sellHref?:string}) {
 const [filter,setFilter] = useState<OfferFilter>("all");
 const [sort,setSort] = useState<OfferSort>("price");
 const available = compareOffers(offers,"all","price");
 const visible = compareOffers(offers,filter,sort);
 return <section aria-label="판매자별 매물 비교" className="mt-2 bg-card px-4 py-4 md:mt-4 md:px-0">
  <div className="flex min-h-11 items-center justify-between gap-4">
   <h2 className="text-lg font-bold">판매 중인 매물 <span className="tabular-nums">{available.length}</span></h2>
   {sellHref && <Link href={sellHref} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-meta font-medium underline-offset-4 hover:underline focus-visible:outline-2">이 상품 판매<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m9 5 7 7-7 7" /></svg></Link>}
  </div>
  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
   <div className="flex w-full max-w-lg gap-1 rounded bg-chip p-1" role="group" aria-label="상품 상태">
    {filters.map(item=><button key={item.value} type="button" aria-pressed={filter===item.value} onClick={()=>setFilter(item.value)}
     className={`min-h-11 min-w-0 flex-1 rounded text-meta focus-visible:outline-2 ${filter===item.value?"bg-card":"text-sub"}`}>{item.label}</button>)}
   </div>
   <label className="ml-auto flex items-center gap-2 text-meta"><span className="sr-only">정렬</span><select aria-label="매물 정렬" value={sort} onChange={e=>setSort(e.target.value as OfferSort)} className="min-h-11 rounded border border-line bg-card px-2 text-ink">
    <option value="price">낮은 가격순</option><option value="delivered">배송비 포함순</option><option value="newest">최신순</option>
   </select></label>
  </div>
  <p role="status" className="sr-only">{visible.length}개 매물</p>
  <ol className="divide-y divide-line">
   {visible.map(offer=>{
    const {listing,seller} = offer;
    const shipping = offerShipping(offer);
    const methods = offerShippingOptions(offer);
    return <li key={listing.id} data-offer-id={listing.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-4 md:grid-cols-[minmax(0,1fr)_auto_4rem] md:gap-5">
     <div data-offer-summary className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
      <Link href={`/listings/${listing.id}`} aria-label={`${seller.nickname} 매물 실물·상태`} className="shrink-0 rounded focus-visible:outline-2">
       <Thumb src={listing.photos[0]} alt={`${seller.nickname} 실물사진`} type={listing.goodsType} className="size-16 rounded" />
      </Link>
      <div className="flex min-w-0 flex-col items-start gap-1.5">
       <Link href={`/sellers/${seller.id}`} className="min-w-0 break-words text-meta font-medium underline-offset-4 hover:underline">{seller.nickname}<VerifiedBadge verified={seller.verified} /></Link>
       <GradeChips listing={listing} />
       {listing.memo && <p className="line-clamp-2 whitespace-pre-wrap break-words text-meta text-sub">{listing.memo}</p>}
       {listing.quantity>1 && <p className="text-xs text-sub">남은 수량 {listing.quantity}</p>}
      </div>
     </div>
     <div data-offer-pricing className="min-w-0 space-y-1 tabular-nums md:text-right">
      <p className="text-base font-bold">{won(listing.price)}</p>
      {methods.length ? <dl className="flex items-baseline gap-x-3 text-xs text-sub md:justify-end">{methods.map(method=><div key={method.method} className="flex items-baseline gap-x-1 whitespace-nowrap"><dt>{SHIP_METHOD_LABEL[method.method]}</dt><dd>{method.fee===0?"무료":won(method.fee)}</dd></div>)}</dl> : <p className="text-xs text-sub">배송비 확인 필요</p>}
      {sort==="delivered" && shipping && <MetaLine data-offer-total className="text-xs font-medium md:justify-end" items={[`합계 ${won(listing.price+shipping.fee)}`, SHIP_METHOD_LABEL[shipping.method]]} />}
     </div>
     <Link href={`/listings/${listing.id}`} aria-label={`${seller.nickname} 매물 보기`} className="flex min-h-11 items-center justify-center rounded border border-ink px-4 text-meta font-medium hover:bg-chip focus-visible:outline-2">보기</Link>
    </li>;
   })}
  </ol>
  {visible.length===0 && <div className="py-10 text-center"><p className="text-sm text-sub">{available.length ? "조건에 맞는 매물 없음" : "판매 중인 매물 없음"}</p>
   {available.length>0 && <button onClick={()=>setFilter("all")} className="mt-3 min-h-11 text-sm underline">조건 초기화</button>}
  </div>}
 </section>;
}
