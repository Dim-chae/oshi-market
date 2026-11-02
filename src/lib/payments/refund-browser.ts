import {supabase} from '@/lib/supabase';
export async function refreshRefund(orderId:string) {
 const {data:{session}}=await supabase.auth.getSession();
 if(!session)throw Error('로그인 필요');
 const response=await fetch('/api/payments/refunds',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({orderId})});
 if(!response.ok)throw Error('환불 확인 중 · 다시 조회');
}
