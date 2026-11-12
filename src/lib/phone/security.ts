import { createHmac, randomInt } from 'node:crypto';

export function normalizeMobile(value: unknown) {
  if (typeof value !== 'string') throw new Error('invalid phone');
  const phone = value.replace(/[\s-]/g, '').replace(/^\+82/, '0');
  if (!/^010\d{8}$/.test(phone)) throw new Error('invalid phone');
  return phone;
}
export function phoneDigest(secret: string, value: string) {
  return createHmac('sha256', secret).update(value).digest('hex');
}
export function newCode() { return randomInt(100000, 1000000).toString(); }
export function smsMode(env: NodeJS.ProcessEnv) {
  if (env.SOLAPI_API_KEY && env.SOLAPI_API_SECRET && env.SOLAPI_SENDER) return 'live';
  if (env.NODE_ENV === 'development') return 'test';
  throw new Error('SMS unavailable');
}
