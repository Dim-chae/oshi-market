"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/useAuth";
import { supabase } from "@/lib/supabase";
export function NotificationSettings() {
  const user=useAuth();
  const [value,setValue]=useState({wish_alerts:true,unread_badge:true});
  const [owner,setOwner]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState(false);
  const running=useRef(false);
  const load=useCallback(async()=>{
    if(!user)return;
    const {data,error}=await supabase.from("notification_preferences").select("wish_alerts, unread_badge").eq("user_id",user.id).maybeSingle();
    setError(error?"설정 조회 실패 · 다시 조회":"");
    if(!error){setValue(data??{wish_alerts:true,unread_badge:true});setOwner(user.id);}setLoading(false);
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
  return <section className="grow bg-card px-4 py-5 md:px-0" aria-label="알림 설정">
    {loading&&<p role="status" className="py-5 text-sm">불러오는 중</p>}
    {error&&<p role="alert" className="py-3 text-sm text-point">{error}</p>}
    {!loading&&owner!==user.id?<button onClick={()=>{setLoading(true);void load();}} className="min-h-11 text-sm underline">다시 조회</button>:<fieldset disabled={loading||busy}>
      <label className="flex min-h-14 items-center justify-between gap-3 border-b border-line text-sm">위시 매물 알림<input type="checkbox" checked={value.wish_alerts} onChange={e=>{setSaved(false);setValue({...value,wish_alerts:e.target.checked});}} /></label>
      <label className="flex min-h-14 items-center justify-between gap-3 border-b border-line text-sm">미확인 알림 배지<input type="checkbox" checked={value.unread_badge} onChange={e=>{setSaved(false);setValue({...value,unread_badge:e.target.checked});}} /></label>
      <div className="border-b border-line py-4"><p className="text-sm">거래·운영 알림</p><p className="mt-1 text-xs text-sub">필수 수신</p></div>
      <button type="button" onClick={save} disabled={busy||loading} className="mt-5 min-h-11 w-full rounded bg-accent text-sm font-bold text-white disabled:opacity-40">{busy?"저장 중…":"저장"}</button>
      {saved&&<p role="status" className="mt-3 text-center text-sm">저장 완료</p>}
    </fieldset>}
  </section>;
}
