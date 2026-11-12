import { createClient } from '@supabase/supabase-js';
import { readBoundedText } from '@/lib/request-body';
import { newCode, normalizeMobile, phoneDigest, smsMode } from '@/lib/phone/security';
import { sendCode } from '@/lib/phone/send';

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  const reply = (error: string, status: number) => Response.json({ error }, { status, headers });
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply('요청 확인 필요', 403);
  try {
    const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
    if (!token) return reply('로그인 필요', 401);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const client = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
    const { data: { user }, error } = await client.auth.getUser(token);
    if (error || !user) return reply('로그인 필요', 401);
    const { action, phone, code } = JSON.parse(await readBoundedText(request, 2048));
    const secret = process.env.PHONE_HASH_SECRET;
    if (!secret || secret.length < 32 || !process.env.SUPABASE_SERVICE_ROLE_KEY) return reply('문자 인증 준비 중', 503);
    const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const access = await client.rpc('check_withdrawal_access');
    if (access.error) return reply('계정 상태 확인 필요', 403);
    if (action === 'send') {
      let mode: 'live' | 'test';
      try { mode = smsMode(process.env); } catch { return reply('문자 인증 준비 중', 503); }
      const mobile = normalizeMobile(phone);
      const otp = newCode();
      const result = await db.rpc('begin_phone_challenge', { p_user: user.id, p_phone: phoneDigest(secret, 'phone:' + mobile), p_code: phoneDigest(secret, `${user.id}:${otp}`), p_test: mode === 'test' });
      if (result.error) return reply('인증 요청 실패', 503);
      if (result.data !== true) return reply('재전송 제한 · 잠시 후 재시도', 429);
      try {
        if (mode === 'test') console.info(`[local SMS test] ${otp}`);
        else await sendCode(mobile, otp);
      } catch {
        // Invalidate only this challenge; a newer request must remain intact.
        await db.from('phone_challenges').delete().eq('user_id', user.id).eq('code_hash', phoneDigest(secret, `${user.id}:${otp}`));
        return reply('문자 발송 실패 · 잠시 후 재시도', 502);
      }
      return Response.json({ sent: true, test: mode === 'test' }, { headers });
    }
    if (action !== 'verify' || typeof code !== 'string' || !/^\d{6}$/.test(code)) return reply('인증번호 6자리 필요', 400);
    const result = await db.rpc('finish_phone_challenge', { p_user: user.id, p_code: phoneDigest(secret, `${user.id}:${code}`) });
    if (result.error || result.data !== true) return reply('인증 실패 · 번호 중복·인증번호·유효시간 확인', 400);
    return Response.json({ verified: true }, { headers });
  } catch { return reply('문자 인증 요청 실패', 400); }
}
