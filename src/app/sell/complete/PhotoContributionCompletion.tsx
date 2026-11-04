"use client";
import Link from "next/link";
import {useAuth} from "@/components/useAuth";
import {usePhotoContribution} from "@/components/usePhotoContribution";
import {PhotoContributionTerms} from "@/components/PhotoContributionTerms";
import {Thumb} from "@/components/Thumb";
import {won} from "@/lib/format";
import type {Listing} from "@/lib/types";
export function PhotoContributionCompletion({listing,title}:{listing:Listing;title:string}){
 const user=useAuth();
 const settings=usePhotoContribution(user?.id);
 const pending=settings.value?.allowed===null&&settings.value?.first_listing_id===listing.id;
 return <div className="grow bg-card md:mx-auto md:w-full md:max-w-xl">
  <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-6 md:px-0">
   <div className="flex min-w-0 items-center gap-3">
    <svg data-completion-mark aria-hidden="true" focusable="false" viewBox="0 0 36 36" className="size-9 shrink-0">
     <circle cx="18" cy="18" r="18" fill="currentColor"/>
     <path d="m10 18 5 5 11-11" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
    <h1 className="text-xl font-bold leading-snug">매물 등록 완료</h1>
   </div>
   <Link href={`/listings/${listing.id}`} className="inline-flex min-h-11 shrink-0 items-center text-[13px] underline underline-offset-4">매물 보기</Link>
  </div>
  {user===undefined||!!user&&settings.loading?<p role="status" className="p-4 text-sm">불러오는 중</p>:!user?<Link href={`/login?next=${encodeURIComponent(`/sell/complete?listing=${listing.id}`)}`} className="inline-flex min-h-11 items-center px-4 underline">로그인 필요</Link>:<div className="px-4 py-6 md:px-0">
   {settings.error&&<p role="alert" className="mb-4 text-sm text-point">{settings.error}</p>}
   {!settings.value&&<button onClick={settings.retry} className="min-h-11 text-sm underline">다시 조회</button>}
   {pending&&<section aria-label="상품 대표사진 제공 안내">
    <h2 className="text-2xl font-bold leading-snug">사진으로 함께 채우는<br/>굿즈 도감</h2>
    <p className="mt-3 break-keep text-sm leading-6 text-ink/70"><span className="block">상품마다 대표사진을 모으고 있습니다.</span><span className="block">같은 굿즈를 찾고, 매물별 가격과 상태를 비교하는 데 쓰입니다.</span></p>
    <div className="my-5 grid grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] gap-3">
     <figure className="min-w-0"><figcaption className="mb-2 text-xs text-ink/70">등록한 사진</figcaption><Thumb src={listing.photos[0]} type={listing.goodsType} alt="등록한 매물 사진" className="aspect-square w-full rounded"/><p className="mt-2 text-xs text-ink/70">올린 사진 중 일부</p></figure>
     <svg aria-hidden="true" className="mt-20 text-ink/70" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>
     <figure className="min-w-0"><figcaption className="mb-2 text-xs text-ink/70">상품 목록 적용 예시</figcaption><Thumb src={listing.photos[0]} type={listing.goodsType} alt="상품 대표사진 적용 예시" className="aspect-square w-full rounded"/><p className="mt-2 truncate text-[13px]">{title}</p><p className="mt-1 text-sm font-bold">{won(listing.price)}~</p></figure>
    </div>
    <PhotoContributionTerms/>
    <fieldset disabled={settings.busy} className="mt-5 flex gap-2" aria-label="사진 제공 선택">
     <button type="button" onClick={()=>void settings.save(false)} className="min-h-12 flex-1 rounded border border-line px-2 text-sm disabled:opacity-40">참여 안 함</button>
     <button type="button" onClick={()=>void settings.save(true)} className="min-h-12 flex-1 rounded bg-ink px-2 text-sm font-bold text-white disabled:opacity-40">{settings.busy?"저장 중…":"사진 제공에 참여"}</button>
    </fieldset>
    <p className="mt-3 text-center text-xs text-ink/70">한 번 선택하면 다시 묻지 않음 · MY에서 변경 가능</p>
   </section>}
   {settings.value&&!pending&&<div className="flex items-center justify-between gap-4 border-b border-line pb-4 text-sm"><p role="status">{settings.value.allowed===true?"사진 제공 참여 중":settings.value.allowed===false?"사진 제공 미참여":"사진 제공 미선택"}</p><Link href="/me/photo-contribution" className="inline-flex min-h-11 shrink-0 items-center gap-1 text-[13px] text-ink/70">참여 설정<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m9 6 6 6-6 6"/></svg></Link></div>}
  </div>}
  <Link href="/" className="flex min-h-11 items-center justify-center px-4 pb-5 text-sm text-ink/70">홈으로</Link>
 </div>;
}
