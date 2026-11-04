"use client";
import Link from "next/link";
import {useState} from "react";
import {useAuth} from "@/components/useAuth";
import {usePhotoContribution} from "@/components/usePhotoContribution";
import {PhotoContributionTerms} from "@/components/PhotoContributionTerms";
export function PhotoContributionSettings(){
 const user=useAuth();
 const settings=usePhotoContribution(user?.id);
 const [saved,setSaved]=useState(false);
 if(user===undefined)return null;
 if(!user)return <div className="p-4"><Link className="inline-flex min-h-11 items-center underline" href="/login?next=/me/photo-contribution">로그인 필요</Link></div>;
 return <section aria-label="대표사진 제공 설정" className="grow bg-card px-4 py-5 md:px-0">
  <p className="mb-5 max-w-xl text-sm leading-6">상품마다 대표사진을 모으고 있습니다. 같은 굿즈를 사진으로 찾고 매물별 가격과 상태를 비교하는 데 쓰입니다.</p>
  {settings.loading&&<p role="status" className="py-4 text-sm">불러오는 중</p>}
  {settings.error&&<p role="alert" className="py-3 text-sm text-point">{settings.error}</p>}
  {!settings.loading&&!settings.value&&<button className="min-h-11 underline" onClick={settings.retry}>다시 조회</button>}
  {settings.value&&<>
   <p className="mb-3 text-sm font-medium">{settings.value.allowed===null?"참여 여부 미선택":settings.value.allowed?"사진 제공 참여 중":"사진 제공 미참여"}</p>
   <fieldset disabled={settings.busy} className="mb-5 flex gap-2" aria-label="참여 여부">
    {[{value:true,label:"참여"},{value:false,label:"미참여"}].map(item=><button type="button" key={item.label} aria-pressed={settings.value!.allowed===item.value} onClick={async()=>{setSaved(false);if(await settings.save(item.value))setSaved(true);}} className={`min-h-11 flex-1 rounded border px-4 text-sm disabled:opacity-40 ${settings.value!.allowed===item.value?"border-ink bg-ink font-bold text-white":"border-line"}`}>{item.label}</button>)}
   </fieldset>
   {saved&&<p role="status" className="mb-4 text-sm">설정 저장 완료</p>}
  </>}
  <PhotoContributionTerms/>
 </section>;
}
