import { randomBytes } from 'node:crypto';
import { phoneDigest } from './security';

export async function sendCode(phone: string, code: string) {
  const date = new Date().toISOString();
  const salt = randomBytes(16).toString('hex');
  const response = await fetch('https://api.solapi.com/messages/v4/send-many/detail', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', Authorization: `HMAC-SHA256 apiKey=${process.env.SOLAPI_API_KEY}, date=${date}, salt=${salt}, signature=${phoneDigest(process.env.SOLAPI_API_SECRET!, date + salt)}` },
    body: JSON.stringify({ messages: [{ to: phone, from: process.env.SOLAPI_SENDER, text: `[오시마켓] 인증번호 ${code} (5분 이내 입력)`, type: 'SMS' }] }),
  });
  if (!response.ok) throw new Error('SMS failed');
  const result = await response.json();
  if (result.failedMessageList?.length || result.groupInfo?.count?.registeredSuccess !== 1) throw new Error('SMS rejected');
}
