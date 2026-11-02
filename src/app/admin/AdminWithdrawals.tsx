"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
type Request={id:string;user_id:string;reason:string;nickname:string|null;created_at:string};
export function AdminWithdrawals(){
  const [rows,setRows]=useState<Request[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
  async function load(){const {data,error}=await supabase.rpc("admin_withdrawals");if(error)setError("신청 조회 실패 · 다시 조회");else{setRows(data??[]);setError("");}setLoading(false);}
  useEffect(()=>{void load();},[]);
  return <section aria-label="탈퇴 신청 관리" className="px-4 py-5 md:px-0">
    <div className="flex items-center justify-between"><h2 className="font-bold">탈퇴 신청</h2><button disabled={loading} onClick={()=>{setLoading(true);void load();}} className="min-h-11 text-sm underline">다시 조회</button></div>
    <p className="mt-2 text-sm text-sub">계정 삭제 전 진행 거래·보존 정보 재확인</p>
    {loading?<p role="status" className="py-6 text-sm">불러오는 중</p>:error?<p role="alert" className="py-4 text-sm text-point">{error}</p>:rows.length===0?<p className="py-8 text-sm">탈퇴 신청 없음</p>:rows.map(r=><article key={r.id} className="border-b border-line py-4 text-sm">
      <h3 className="font-bold">{r.nickname??"회원"}</h3><p className="mt-2 break-all text-xs text-sub">회원 번호 {r.user_id}</p><p className="mt-2 whitespace-pre-wrap break-words">{r.reason||"사유 없음"}</p>
    </article>)}
  </section>;
}
