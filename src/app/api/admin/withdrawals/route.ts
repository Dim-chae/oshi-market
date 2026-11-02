import { createClient } from '@supabase/supabase-js';
import { approveWithdrawal } from '@/lib/withdrawals/server';

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({ error: '요청 확인 필요' }, { status: 403, headers });
  const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return Response.json({ error: '로그인 필요' }, { status: 401, headers });
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const userDb = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false },
    });
    const auth = await userDb.auth.getUser(token);
    if (auth.error || !auth.data.user) return Response.json({ error: '로그인 필요' }, { status: 401, headers });
    const admin = await userDb.rpc('is_admin');
    if (admin.error || admin.data !== true) return Response.json({ error: '운영자 권한 필요' }, { status: 403, headers });
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ error: '탈퇴 처리 설정 확인 필요' }, { status: 503, headers });
    if (Number(request.headers.get('content-length') ?? 0) > 1024) throw Error('large request');
    const raw = await request.text();
    if (raw.length > 1024) throw Error('large request');
    const body = JSON.parse(raw);
    if (typeof body.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(body.id)) throw Error('invalid id');
    const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const state = await approveWithdrawal(service, body.id, auth.data.user.id, url);
    return Response.json({ state: state.state }, { headers });
  } catch {
    return Response.json({ error: '탈퇴 처리 미완료 · 거래 상태 확인 후 다시 시도' }, { status: 409, headers });
  }
}
