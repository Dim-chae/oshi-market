import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {verifyPaymentWebhook} from '@/lib/payments/webhook';
import {getTossTestClient} from '@/lib/payments/server';
import {operatePayment,type PaymentSession} from '@/lib/payments/flow';
import {processRefund} from '@/lib/payments/refund-server';

export async function POST(request:Request) {
 const headers={'Cache-Control':'no-store'};
 try {
  if(process.env.PAYMENTS_MODE!=='test' || !process.env.SUPABASE_SERVICE_ROLE_KEY)return Response.json({error:'disabled'},{status:503,headers});
  if(Number(request.headers.get('content-length') ?? 0)>65536) return Response.json({error:'payload too large'},{status:413,headers});
  const raw=await request.text();
  if(raw.length>65536)return Response.json({error:'payload too large'},{status:413,headers});
  if(!verifyPaymentWebhook(raw,request.headers,process.env.TOSS_WEBHOOK_SECURITY_KEY))return Response.json({error:'invalid signature'},{status:401,headers});
  const event=JSON.parse(raw);
  if(event?.eventType!=='PAYMENT_STATUS_CHANGED' || typeof event.data?.orderId!=='string' || !/^[0-9a-f-]{36}$/.test(event.data.orderId) || typeof event.data?.paymentKey!=='string' || event.data.paymentKey.length>200)return Response.json({ignored:true},{headers});
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const result=await db.from('test_payment_sessions').select('id,buyer_id,amount,payment_key').eq('id',event.data?.orderId).eq('payment_key',event.data?.paymentKey).maybeSingle();
  if(result.error)throw Error('session lookup failed');
  if(!result.data)return Response.json({ignored:true},{headers});
  const session=result.data;
  const hash=createHash('sha256').update(JSON.stringify(event)).digest('hex');
  const receipt=await db.rpc('payment_webhook_receipt',{p_hash:hash,p_session:session.id});
  if(receipt.error)throw Error('receipt failed');
  if(receipt.data==='done')return Response.json({ok:true},{headers});
  if(receipt.data!=='claimed')throw Error('receipt busy');
  const provider=getTossTestClient();
  const store=async(action:string,key?:string):Promise<PaymentSession>=>{
   const operation=await db.rpc('test_payment_operation',{p_id:session.id,p_buyer:session.buyer_id,p_action:action,p_key:key ?? null});
   if(operation.error)throw Error('storage unavailable');return operation.data as PaymentSession;
  };
  await operatePayment(store,provider,'read');
  const refunds=await db.from('payment_refunds').select('id').eq('session_id',session.id).neq('state','done').limit(20);
  if(refunds.error)throw Error('queue unavailable');
  for(const refund of refunds.data ?? [])await processRefund(db,refund.id);
  const canonical=await provider.lookup({paymentKey:session.payment_key,orderId:session.id,amount:session.amount});
  const held=await db.rpc('hold_pg_payment',{p_id:session.id,p_balance:canonical.balanceAmount});
  if(held.error)throw Error('hold failed');
  const finished=await db.rpc('payment_webhook_receipt',{p_hash:hash,p_session:session.id,p_finish:true});
  if(finished.error)throw Error('receipt finish failed');
  return Response.json({ok:true},{headers});
 }catch{return Response.json({error:'webhook reconciliation pending'},{status:503,headers});}
}
