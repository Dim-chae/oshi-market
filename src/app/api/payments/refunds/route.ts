import {createClient} from '@supabase/supabase-js';
import {processRefund} from '@/lib/payments/refund-server';
import {readBoundedText} from '@/lib/request-body';
export async function POST(request:Request) {
 const headers={'Cache-Control':'no-store'};
 try {
  if(request.headers.get('origin')!==new URL(request.url).origin) return Response.json({error:'요청 확인 필요'},{status:403,headers});
  const token=/^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if(!token)return Response.json({error:'로그인 필요'},{status:401,headers});
  if(process.env.PAYMENTS_MODE!=='test' || !process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('disabled');
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await db.auth.getUser(token);
  if(error || !user)return Response.json({error:'로그인 필요'},{status:401,headers});
  const access=await db.rpc('check_withdrawal_access');
  if(access.error)return Response.json({error:'계정 상태 확인 필요'},{status:403,headers});
  const raw=await readBoundedText(request,1024);
  const {orderId}=JSON.parse(raw);
  if(typeof orderId!=='string' || !/^[0-9a-f-]{36}$/.test(orderId))throw Error('invalid order');
  const order=await db.from('orders').select('id').eq('id',orderId).maybeSingle();
  if(order.error || !order.data)return Response.json({error:'주문 조회 불가'},{status:404,headers});
  const service=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const queue=await service.from('payment_refunds').select('id').eq('order_id',orderId).neq('state','done').limit(1);
  if(queue.error)throw Error('queue unavailable');
  for(const row of queue.data ?? [])await processRefund(service,row.id);
  return Response.json({ok:true},{headers});
 }catch{return Response.json({error:'환불 확인 중 · 다시 조회'},{status:409,headers});}
}
