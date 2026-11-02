"use client";

import {useState} from "react";
import Link from "next/link";
import {GradeChips} from "./GradeChips";
import {Thumb} from "./Thumb";
import {VerifiedBadge} from "./VerifiedBadge";
import {compareOffers,offerShipping,type OfferFilter,type OfferSort,type ProductOffer} from "@/lib/product-comparison";
import {won} from "@/lib/format";
import {SHIP_METHOD_LABEL} from "@/lib/types";

const filters: {value:OfferFilter;label:string}[] = [
 {value:"all",label:"전체"},{value:"sealed",label:"미개봉"},
 {value:"A",label:"개봉 A"},{value:"B",label:"개봉 B"},{value:"C",label:"개봉 C"},
];

export function ProductOffers({offers}: {offers:ProductOffer[]}) {
 const [filter,setFilter] = useState<OfferFilter>("all");
 const [sort,setSort] = useState<OfferSort>("price");
 const [normalOnly,setNormalOnly] = useState(false);
 const available = compareOffers(offers,"all","price");
 const visible = compareOffers(offers,filter,sort,normalOnly);
 return <section aria-label="판매자별 매물 비교" className="mt-2 bg-card px-4 py-6 md:mt-10 md:px-0">
  <div className="flex items-baseline justify-between gap-3">
   <h2 className="text-lg font-bold">판매 중인 매물 <span className="tabular-nums">{available.length}</span></h2>
   <span className="text-xs text-ink/70">실물사진 기준</span>
  </div>
  <div className="mt-4 flex gap-1 rounded bg-chip p-1" role="group" aria-label="상품 상태">
   {filters.map(item=><button key={item.value} type="button" aria-pressed={filter===item.value} onClick={()=>setFilter(item.value)}
    className={`min-h-11 min-w-0 flex-1 rounded text-[13px] focus-visible:outline-2 ${filter===item.value?"bg-card font-bold":"text-ink/70"}`}>{item.label}</button>)}
  </div>
  <div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-line py-3">
   <label className="flex min-h-11 items-center gap-2 text-[13px]"><input type="checkbox" checked={normalOnly} onChange={e=>setNormalOnly(e.target.checked)} className="size-4 accent-ink" />일반택배만</label>
   <label className="flex items-center gap-2 text-[13px]">정렬<select aria-label="매물 정렬" value={sort} onChange={e=>setSort(e.target.value as OfferSort)} className="min-h-11 rounded border border-line bg-card px-2 text-ink">
    <option value="price">낮은 가격순</option><option value="delivered">배송비 포함순</option><option value="newest">최신순</option>
   </select></label>
  </div>
  <p role="status" className="py-3 text-xs text-ink/70">{visible.length}개 매물</p>
  <div aria-hidden="true" className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_9rem_7rem] gap-5 border-y border-line bg-chip px-3 py-3 text-xs text-ink/70 md:grid">
   <span>실물·상태</span><span>판매자</span><span className="text-right">상품·배송비</span><span />
  </div>
  <ol className="divide-y divide-line">
   {visible.map(offer=>{
    const {listing,seller} = offer;
    const shipping = offerShipping(offer);
    return <li key={listing.id} data-offer-id={listing.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 py-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_9rem_7rem] md:gap-5 md:px-3">
     <Link href={`/listings/${listing.id}`} aria-label={`${seller.nickname} 매물 실물·상태`} className="col-span-2 flex min-w-0 items-start gap-3 rounded focus-visible:outline-2 md:col-span-1">
      <Thumb src={listing.photos[0]} alt={`${seller.nickname} 실물사진`} type={listing.goodsType} className="size-20 shrink-0 rounded md:size-24" />
      <div className="min-w-0 py-1"><GradeChips listing={listing} />
       {listing.memo && <p className="mt-2 line-clamp-2 whitespace-pre-wrap break-words text-[13px] text-ink/70">{listing.memo}</p>}
       {listing.quantity>1 && <p className="mt-2 text-xs text-ink/70">남은 수량 {listing.quantity}</p>}
      </div>
     </Link>
     <Link href={`/sellers/${seller.id}`} className="min-w-0 self-start break-words text-[13px] underline-offset-4 hover:underline md:self-center">{seller.nickname}<VerifiedBadge verified={seller.verified} /></Link>
     <div className="col-start-2 row-span-2 text-right tabular-nums md:col-start-auto md:row-span-1">
      <p className="text-base font-bold">{won(listing.price)}</p>
      <p className="mt-1 text-xs text-ink/70">{shipping ? `${SHIP_METHOD_LABEL[shipping.method]} ${shipping.fee===0?"무료":won(shipping.fee)}` : "배송비 확인 필요"}</p>
      {sort==="delivered" && shipping && <p className="mt-1 text-[13px] font-medium">합계 {won(listing.price+shipping.fee)}</p>}
     </div>
     <Link href={`/listings/${listing.id}`} aria-label={`${seller.nickname} 매물 보기`} className="flex min-h-11 items-center justify-center rounded border border-ink px-3 text-[13px] font-bold hover:bg-chip focus-visible:outline-2 md:col-auto">매물 보기</Link>
    </li>;
   })}
  </ol>
  {visible.length===0 && <div className="py-12 text-center"><p className="text-sm text-ink/70">{available.length ? "조건에 맞는 매물 없음" : "판매 중인 매물 없음"}</p>
   {available.length>0 && <button onClick={()=>{setFilter("all");setNormalOnly(false);}} className="mt-3 min-h-11 text-sm underline">조건 초기화</button>}
  </div>}
 </section>;
}
