import type {PaymentSnapshot} from './toss-test-client';
export type RefundOperation = {
 id:string; sessionId:string; paymentKey:string; paymentAmount:number;
 amount:number; state:'queued'|'processing'|'done'; operationKey:string; balanceBefore:number;
};
type RefundStore=(action:'read'|'claim'|'finish',transactionKey?:string)=>Promise<RefundOperation>;
type Provider={
 lookup(input:{paymentKey:string;orderId:string;amount:number}):Promise<PaymentSnapshot>;
 cancel(snapshot:PaymentSnapshot,input:{amount:number;reason:string;operationKey:string}):Promise<PaymentSnapshot>;
};

export async function reconcileRefund(store:RefundStore,provider:Provider) {
 let operation=await store('read');
 if(operation.state==='done') return operation;
 operation=await store('claim');
 if(operation.state!=='processing') return operation;
 const expected={paymentKey:operation.paymentKey,orderId:operation.sessionId,amount:operation.paymentAmount};
 let snapshot=await provider.lookup(expected);
 const after=operation.balanceBefore-operation.amount;
 const evidence=()=>snapshot.refunds?.find(record=>record.operationKey===operation.operationKey && record.amount===operation.amount);
 if(!evidence()) {
  // A changed balance alone does not identify this operation. Do not refund twice.
  if(snapshot.balanceAmount!==operation.balanceBefore || !['DONE','PARTIAL_CANCELED'].includes(snapshot.status)) throw Error('refund reconciliation required');
  snapshot=await provider.cancel(snapshot,{amount:operation.amount,reason:`oshi-refund:${operation.operationKey}`,operationKey:operation.operationKey});
 }
 const record=evidence();
 if(!record || snapshot.balanceAmount!==after) throw Error('refund evidence mismatch');
 return store('finish',record.transactionKey);
}
