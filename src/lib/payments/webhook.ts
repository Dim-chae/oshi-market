import {createHmac,timingSafeEqual} from 'node:crypto';
export function verifyPaymentWebhook(raw:string,headers:Headers,securityKey:string|undefined,now=Date.now()) {
 if(!securityKey || !/^[a-fA-F0-9]{64}$/.test(securityKey))return false;
 const time=headers.get('tosspayments-webhook-transmission-time');
 const signatures=headers.get('tosspayments-webhook-signature');
 if(!time || !signatures || Math.abs(now-Date.parse(time))>300000 || !Number.isFinite(Date.parse(time)))return false;
 const expected=createHmac('sha256',Buffer.from(securityKey,'hex')).update(`${raw}:${time}`).digest();
 return signatures.split(',').some(part=>{
  const match=/^v1:([A-Za-z0-9+/]+={0,2})$/.exec(part.trim());
  if(!match)return false;
  const actual=Buffer.from(match[1],'base64');
  return actual.length===expected.length && timingSafeEqual(actual,expected);
 });
}
