import {createClient} from '@supabase/supabase-js';
import {processRefund} from '@/lib/payments/refund-server';
import {getTossTestClient} from '@/lib/payments/server';
import {operatePayment, type PaymentSession} from '@/lib/payments/flow';

// Invoke from an authenticated scheduler. No provider event payload is trusted.
export async function POST(request:Request) {
 const headers={'Cache-Control':'no-store'};
 const secret=process.env.PAYMENTS_RECONCILE_SECRET;
 if(!secret || secret.length<32 || request.headers.get('authorization')!==`Bearer ${secret}`)
  return Response.json({error:'unauthorized'},{status:401,headers});
 try {
  const provider=getTossTestClient();
  if(!process.env.SUPABASE_SERVICE_ROLE_KEY) throw Error('disabled');
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const expired=await db.rpc('expire_orders');
  if(expired.error) throw Error('expiry failed');
  const {data,error}=await db.from('test_payment_sessions').select('id,buyer_id').in('state',['confirming','cancelling']).order('checked_at',{ascending:true,nullsFirst:true}).limit(50);
  if(error) throw Error('queue failed');
  let resolved=0, pending=0;
  for(const row of data ?? []) {
   try {
    const store=async(action:string,key?:string):Promise<PaymentSession>=>{
     const result=await db.rpc('test_payment_operation',{p_id:row.id,p_buyer:row.buyer_id,p_action:action,p_key:key ?? null});
     if(result.error) throw Error('storage failed');
     return result.data as PaymentSession;
    };
    const result=await operatePayment(store,provider,'read');
    if(['confirmed','cancelled'].includes(result.state)) resolved++; else pending++;
   } catch {pending++;}
  }
  const refunds=await db.from('payment_refunds').select('id').neq('state','done').order('checked_at',{ascending:true,nullsFirst:true}).limit(50);
  if(refunds.error)throw Error('refund queue unavailable');
  for(const refund of refunds.data ?? []) {
   try {await processRefund(db,refund.id);resolved++;} catch {pending++;}
  }
  return Response.json({resolved,pending},{headers});
 } catch {return Response.json({error:'reconciliation unavailable'},{status:503,headers});}
}
