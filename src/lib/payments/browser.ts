import { supabase } from '@/lib/supabase';
export async function paymentRequest(body:Record<string,unknown>) {
 const {data:{session}}=await supabase.auth.getSession();
 if(!session) throw new Error('로그인 필요');
 const response=await fetch('/api/payments',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify(body)});
 const data=await response.json();
 if(!response.ok) throw new Error(data.error ?? '결제 연결 실패');
 return data as {id:string;state:string;amount:number;clientKey:string;expiresAt:string};
}
