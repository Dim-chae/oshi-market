'use client';
import {useCallback, useEffect, useState} from 'react';
import Script from 'next/script';
import Link from 'next/link';
import {TopBar} from '@/components/TopBar';
import {Card} from '@/components/Card';
import {paymentRequest} from '@/lib/payments/browser';
import {useCart} from '@/components/CartProvider';
import {supabase} from '@/lib/supabase';
import {CHECKOUT_REQUEST_KEY, readCheckoutRequest} from '@/lib/checkout-request';
import {won} from '@/lib/format';

type Session = Awaited<ReturnType<typeof paymentRequest>>;
declare global { interface Window { TossPayments?: (key:string)=>{payment:(input:{customerKey:string})=>{requestPayment:(input:Record<string,unknown>)=>Promise<void>}} } }
export default function PaymentPage() {
  const {removeMany}=useCart();
  const [session,setSession]=useState<Session>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [sdk,setSdk]=useState(false);
  const update=useCallback(async(action='read') => {
    setBusy(true);setError('');
    try {
      const params=new URLSearchParams(window.location.search);
      let id=params.get('session');
      if (!id) try { id=sessionStorage.getItem('oshi-payment-session'); } catch {}
      if (!id) throw new Error('결제 세션 없음');
      const key=params.get('paymentKey');
      const result=await paymentRequest({action:action==='read' && key?'confirm':action,id,paymentKey:key,amount:Number(params.get('amount'))});
      setSession(result);
      if (result.state==='confirmed' || result.state==='cancelled') {
        try {
          if (sessionStorage.getItem('oshi-payment-session') === result.id) {
            const {data}=await supabase.auth.getSession();
            const pending=data.session ? readCheckoutRequest(data.session.user.id,sessionStorage) : null;
            if (result.state==='confirmed' && pending?.payload.pg) removeMany(pending.payload.groups.flatMap(group=>group.p_listing_ids));
            sessionStorage.removeItem(CHECKOUT_REQUEST_KEY);
            sessionStorage.removeItem('oshi-payment-request');
          }
        } catch {}
        history.replaceState(null,'',`/checkout/payment?session=${result.id}`);
      }
    } catch(e) {setError(e instanceof Error?e.message:'결제 연결 실패');}
    finally {setBusy(false);}
  },[removeMany]);
  useEffect(()=>{
    let mounted=true;
    void Promise.resolve().then(()=>{if(mounted)void update();});
    return ()=>{mounted=false;};
  },[update]);
  return <><TopBar title="테스트 결제" backHref="/cart" />
    {session?.state==='ready' && <Script src="https://js.tosspayments.com/v2/standard" onReady={()=>setSdk(true)} onError={()=>setError('결제창 연결 실패, 다시 시도')} />}
    <Card><p className="mb-4 text-sm text-point">테스트 결제, 실제 청구 없음</p>
      {session && <p className="mb-4 flex flex-wrap gap-x-2 font-bold"><span>{won(session.amount)}</span><span>{({ready:'결제 대기',confirming:'승인 확인 중',confirmed:'결제 승인 완료',refunding:'주문 환불 확인 중',review:'결제 대사 확인 필요',cancelling:'취소 확인 중',cancelled:'결제 취소 완료'} as Record<string,string>)[session.state]}</span></p>}
      {error && <p role="alert" className="mb-3 text-sm text-point">{error}</p>}
      {session?.state==='ready' && <button disabled={busy || !sdk} className="mb-3 h-12 w-full rounded bg-accent text-white disabled:opacity-40" onClick={async()=>{
        setBusy(true);setError('');
        try {
          const origin=window.location.origin;
          await window.TossPayments!(session.clientKey).payment({customerKey:session.id}).requestPayment({
            method:'CARD',amount:{currency:'KRW',value:session.amount},orderId:session.id,orderName:'오시마켓 테스트 주문',
            successUrl:`${origin}/checkout/payment?session=${session.id}`,failUrl:`${origin}/checkout/payment?session=${session.id}`,
          });
        } catch {setError('결제 중단, 재시도 또는 취소');setBusy(false);}
      }}>테스트 결제창 열기</button>}
      <button disabled={busy} className="mb-3 h-11 w-full rounded border border-line disabled:opacity-40" onClick={()=>void update()}>결제 상태 다시 확인</button>
      {session && !['cancelled','cancelling','refunding','review'].includes(session.state) && <button disabled={busy} className="mb-3 h-11 w-full rounded border border-line disabled:opacity-40" onClick={()=>void update('cancel')}>테스트 결제 취소</button>}
      {session?.state==='confirmed' && <Link className="block py-3 text-center underline" href="/orders">주문 내역</Link>}
      <Link className="block py-3 text-center underline" href="/cart">장바구니</Link>
    </Card></>;
}
