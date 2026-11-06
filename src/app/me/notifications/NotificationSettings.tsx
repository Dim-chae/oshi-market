"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/useAuth";
import { supabase } from "@/lib/supabase";
const defaults = {wish_alerts:true, review_alerts:true, product_request_alerts:true, genre_request_alerts:true, unread_badge:true};
const groups = [
  {title:"알림 종류", options:[
    ["wish_alerts", "위시 매물 등록"],
    ["review_alerts", "받은 후기"],
    ["product_request_alerts", "상품 등록 요청 결과"],
    ["genre_request_alerts", "장르 등록 요청 결과"],
  ]},
  {title:"화면 표시", options:[["unread_badge", "미확인 알림 배지"]]},
] as const;
export function NotificationSettings() {
  const user=useAuth();
  const [value,setValue]=useState(defaults);
  const [owner,setOwner]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState(false);
  const running=useRef(false);
  const load=useCallback(async()=>{
    if(!user)return;
    const {data,error}=await supabase.from("notification_preferences").select("wish_alerts, review_alerts, product_request_alerts, genre_request_alerts, unread_badge").eq("user_id",user.id).maybeSingle();
    setError(error?"설정 조회 실패 · 다시 조회":"");
    if(!error){setValue({...defaults,...data});setOwner(user.id);}setLoading(false);
  },[user]);
  useEffect(()=>{void load();},[load]);
  if(user===undefined)return null;
  if(!user)return <div className="px-4 py-8 text-sm"><Link href="/login?next=/me/notifications" className="underline">로그인 필요</Link></div>;
  async function save(){
    if(!user||running.current||owner!==user.id)return;
    running.current=true;setBusy(true);setError("");setSaved(false);
    try{const {error}=await supabase.from("notification_preferences").upsert({user_id:user.id,...value});
      if(error)setError("설정 저장 실패 · 다시 시도");else{setSaved(true);window.dispatchEvent(new Event("oshi-notification-preferences"));}
    }catch{setError("설정 저장 실패 · 다시 시도");}finally{running.current=false;setBusy(false);}
  }
  return <section className="grow w-full bg-card px-4 py-5 md:mx-auto md:max-w-xl md:px-0" aria-label="알림 설정">
    {loading&&<p role="status" className="py-5 text-sm">불러오는 중</p>}
    {error&&<p role="alert" className="py-3 text-sm text-point">{error}</p>}
    {!loading&&owner!==user.id?<button onClick={()=>{setLoading(true);void load();}} className="min-h-11 text-sm underline">다시 조회</button>:<fieldset disabled={loading||busy}>
      {groups.map(group=><div key={group.title} className="mb-6">
        <h2 className="mb-1 text-xs font-medium text-sub">{group.title}</h2>
        {group.options.map(([key,label])=><div key={key} className="flex min-h-16 items-center justify-between gap-4 border-b border-line">
          <span id={`label-${key}`} className="text-sm">{label}</span>
          <button type="button" role="switch" aria-checked={value[key]} aria-labelledby={`label-${key}`}
            onClick={()=>{setSaved(false);setValue({...value,[key]:!value[key]});}}
            className="group flex min-h-11 min-w-11 items-center justify-center disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${value[key]?"bg-accent":"bg-[#c9c9c9]"}`}>
              <span className={`size-5 rounded-full bg-white transition-transform ${value[key]?"translate-x-5":"translate-x-0"}`} />
            </span>
          </button>
        </div>)}
      </div>)}
      <button type="button" onClick={save} disabled={busy||loading} className="mt-5 min-h-11 w-full rounded bg-accent text-sm font-bold text-white disabled:opacity-40">{busy?"저장 중…":"저장"}</button>
      {saved&&<p role="status" className="mt-3 text-center text-sm">저장 완료</p>}
    </fieldset>}
  </section>;
}
