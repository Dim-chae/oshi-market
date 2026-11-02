import type { PaymentSnapshot } from './toss-test-client';
export type PaymentSession = {
 id:string; state:'ready'|'confirming'|'confirmed'|'refunding'|'review'|'cancelling'|'cancelled';
 amount:number; paymentKey:string|null; confirmKey:string; cancelKey:string; expiresAt:string;
};
type Expected = {paymentKey:string;orderId:string;amount:number};
type Provider = {
 confirm(input:Expected,key:string):Promise<PaymentSnapshot>;
 lookup(input:Expected):Promise<PaymentSnapshot>;
 cancel(snapshot:PaymentSnapshot,input:{amount:number;reason:string;operationKey:string}):Promise<PaymentSnapshot>;
};
export type PaymentStore = (action:string,key?:string)=>Promise<PaymentSession>;
export async function operatePayment(store:PaymentStore,provider:Provider,action:'read'|'confirm'|'cancel',key?:string,amount?:number) {
 let s=await store('read');
 if(s.state==='ready' && Date.parse(s.expiresAt)<=Date.now()) s=await store('cancel');
 if(s.state==='cancelled')return s;
 if(action==='confirm') {
  if(amount!==s.amount || !key) throw new Error('payment mismatch');
  const fresh=s.state==='ready';
  s=await store('confirm',key);
  if(fresh && s.state==='confirming') {
   await provider.confirm({paymentKey:s.paymentKey!,orderId:s.id,amount:s.amount},s.confirmKey);
   s=await store('confirmed');
  }
 }
 if(s.state==='confirming') {
  const expected={paymentKey:s.paymentKey!,orderId:s.id,amount:s.amount};
  const result=await provider.lookup(expected);
  if(result.status==='DONE') s=await store('confirmed');
  else if(result.status==='IN_PROGRESS') {
   await provider.confirm(expected,s.confirmKey);
   s=await store('confirmed');
  } else if(['ABORTED','EXPIRED','CANCELED'].includes(result.status)) s=await store('failed');
 }
 if(action==='cancel' && s.state!=='confirming') s=await store('cancel');
 if(s.state==='cancelling') {
  const result=await provider.lookup({paymentKey:s.paymentKey!,orderId:s.id,amount:s.amount});
  if(result.status==='CANCELED') s=await store('cancelled');
  else if(result.status==='DONE' || result.status==='PARTIAL_CANCELED') {
   await provider.cancel(result,{amount:result.balanceAmount,reason:'테스트 주문 취소',operationKey:s.cancelKey});
   s=await store('cancelled');
  }
 }
 return s;
}
