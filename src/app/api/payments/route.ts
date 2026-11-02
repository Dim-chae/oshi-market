import { createClient } from '@supabase/supabase-js';
import { getTossTestClient } from '@/lib/payments/server';
import { operatePayment, type PaymentSession } from '@/lib/payments/flow';

export async function POST(request: Request) {
  const headers = {'Cache-Control': 'no-store'};
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({error:'요청 확인 필요'}, {status:403, headers});
    const provider = getTossTestClient();
    if (!/^test_ck_/.test(process.env.TOSS_CLIENT_KEY ?? '') || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('disabled');
    const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
    if (!token) return Response.json({error:'로그인 필요'}, {status:401, headers});
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const userDb = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      global:{headers:{Authorization:`Bearer ${token}`}}, auth:{persistSession:false,autoRefreshToken:false},
    });
    const {data:{user},error:authError} = await userDb.auth.getUser(token);
    if (authError || !user) return Response.json({error:'로그인 필요'}, {status:401, headers});
    const access = await userDb.rpc('check_withdrawal_access');
    if (access.error) return Response.json({error:'계정 상태 확인 필요'}, {status:403, headers});
    if (Number(request.headers.get('content-length') ?? 0)>65536) throw new Error('large request');
    const raw = await request.text();
    if (raw.length>65536) throw new Error('large request');
    const body = JSON.parse(raw);
    const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
    let id = body.id;
    if (body.action === 'begin') {
      const result = await userDb.rpc('begin_test_payment',{p_request_id:body.requestId,p_groups:body.groups});
      if (result.error) throw new Error('begin failed');
      id = result.data;
    }
    if (typeof id!=='string' || !/^[0-9a-f-]{36}$/.test(id)) throw new Error('invalid id');
    const store = async (action:string,key?:string):Promise<PaymentSession> => {
      const result = await service.rpc('test_payment_operation',{p_id:id,p_buyer:user.id,p_action:action,p_key:key ?? null});
      if (result.error || !result.data) throw new Error('payment storage unavailable');
      return result.data as PaymentSession;
    };
    if (!['begin','read','confirm','cancel'].includes(body.action)) throw new Error('invalid action');
    const session = await operatePayment(store,provider,body.action==='begin'?'read':body.action,body.paymentKey,body.amount);
    return Response.json({id:session.id,state:session.state,amount:session.amount,expiresAt:session.expiresAt,
      clientKey:process.env.TOSS_CLIENT_KEY}, {headers});
  } catch {
    // Never expose provider bodies, access tokens, keys, or database exceptions.
    return Response.json({error:'결제 상태 확인 필요 · 다시 시도'}, {status:409, headers});
  }
}
