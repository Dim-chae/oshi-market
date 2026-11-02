import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {reconcileRefund,type RefundOperation} from './refunds';
import {getTossTestClient} from './server';
export async function processRefund(db:SupabaseClient,id:string) {
 return reconcileRefund(async(action,transactionKey)=>{
  const result=await db.rpc('pg_refund_operation',{p_id:id,p_action:action,p_transaction:transactionKey ?? null});
  if(result.error) throw Error('refund storage unavailable');
  return result.data as RefundOperation;
 },getTossTestClient());
}
