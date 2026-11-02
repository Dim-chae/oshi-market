"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/useAuth";
import { supabase } from "@/lib/supabase";
import { WithdrawalConfirmation } from "./WithdrawalConfirmation";
export function Withdrawal(){
  const user=useAuth();
  if(user===undefined)return null;
  if(!user)return <div className="px-4 py-8 text-sm"><Link href="/login?next=/me/withdraw" className="underline">로그인 필요</Link></div>;
  return <Panel key={user.id} userId={user.id} />;
}
const blockerText=(code:string|null)=>code==="active_orders"?"진행 중 거래 종료 후 신청 가능":code==="last_admin"?"운영자 권한 인계 후 신청 가능":"탈퇴 조건 조회 실패 · 다시 조회";
function Panel({userId}:{userId:string}){
  const [pending,setPending]=useState<string|null>(null);
  const [blocker,setBlocker]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [reason,setReason]=useState("");
  const [consent,setConsent]=useState(false);
  const [confirming,setConfirming]=useState<"request"|"cancel"|null>(null);
  const running=useRef(false);
  const load=useCallback(async()=>{
    const [request,check]=await Promise.all([
      supabase.from("withdrawal_requests").select("id").eq("user_id",userId).eq("status","pending").maybeSingle(),
      supabase.rpc("withdrawal_blocker"),
    ]);
    if(request.error||check.error){setError("탈퇴 조건 조회 실패 · 다시 조회");setReady(false);}
    else{setPending(request.data?.id??null);setBlocker(check.data);setError("");setReady(true);}
    setLoading(false);
  },[userId]);
  useEffect(()=>{void load();},[load]);
  async function act(cancel=false){
    if(running.current||!ready||(!cancel&&(!consent||!!blocker)))return;
    running.current=true;setBusy(true);setError("");
    try{
      const {data,error}=await supabase.rpc(cancel?"cancel_withdrawal":"request_withdrawal",cancel?{p_id:pending}:{p_reason:reason.trim()});
      if(error){setError(error.message.includes("active_orders")?blockerText("active_orders"):error.message.includes("last_admin")?blockerText("last_admin"):"처리 실패 · 다시 시도");}
      else if(cancel){setPending(null);setConsent(false);await load();}else setPending(data);
    }catch{setError("처리 실패 · 다시 시도");}finally{running.current=false;setBusy(false);}
  }
  return <section className="grow bg-card px-4 py-5 md:px-0" aria-label="회원 탈퇴">
    <h1 className="text-lg font-bold">회원 탈퇴 신청</h1>
    <p className="mt-3 text-sm">운영자 확인 후 탈퇴 처리</p>
    <p className="mt-2 text-sm text-sub">신청만으로 계정이 삭제되지는 않습니다. 처리 전까지 신청을 취소할 수 있습니다.</p>
    {loading&&<p role="status" className="py-6 text-sm">탈퇴 조건 확인 중</p>}
    {error&&<p role="alert" className="mt-4 text-sm text-point">{error}</p>}
    {!loading&&!ready&&<button onClick={()=>{setLoading(true);void load();}} className="min-h-11 text-sm underline">다시 조회</button>}
    {!loading&&ready&&(pending?<div className="mt-6 border-t border-line pt-5">
      <p role="status" className="font-bold">탈퇴 신청 접수 완료</p><p className="mt-2 text-sm text-sub">운영자 확인 대기</p>
      <button disabled={busy} onClick={()=>setConfirming("cancel")} className="mt-4 min-h-11 w-full rounded border border-line text-sm disabled:opacity-40">탈퇴 신청 취소</button>
    </div>:<>
      {blocker&&<p className="mt-6 text-sm text-point">{blockerText(blocker)}</p>}
      <p className="mt-6 text-sm">진행 중인 거래가 있으면 거래 종료 후 신청할 수 있습니다.</p>
      <label className="mt-5 block text-sm">탈퇴 사유 <span className="text-xs text-sub">(선택)</span><textarea maxLength={1000} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)} className="mt-2 min-h-28 w-full border border-line bg-transparent p-3 text-sm focus-visible:outline-2" /></label>
      <label className="mt-3 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)} />탈퇴 신청 후 처리 절차를 확인했습니다</label>
      <button disabled={busy||!consent||!!blocker} onClick={()=>setConfirming("request")} className="mt-4 min-h-11 w-full rounded bg-accent text-sm font-bold text-white disabled:opacity-40">{busy?"접수 중…":"탈퇴 신청하기"}</button>
    </>)}
    <Link href="/me?v=profile" className="mt-5 inline-flex min-h-11 items-center text-sm underline">프로필로 돌아가기</Link>
    {confirming&&<WithdrawalConfirmation cancel={confirming==="cancel"} onDismiss={()=>setConfirming(null)} onConfirm={()=>{
      const cancel=confirming==="cancel";
      setConfirming(null);
      void act(cancel);
    }} />}
  </section>;
}
