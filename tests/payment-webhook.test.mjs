import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../src/lib/payments/webhook.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const {verifyPaymentWebhook}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const key='12'.repeat(32),raw='{"eventType":"PAYMENT_STATUS_CHANGED"}';
const now=Date.now(),time=new Date(now).toISOString();
const signature=createHmac('sha256',Buffer.from(key,'hex')).update(`${raw}:${time}`).digest('base64');
const headers=(value=signature)=>new Headers({'tosspayments-webhook-transmission-time':time,'tosspayments-webhook-signature':`v1:${value}`});
test('raw body and transmission time are authenticated, including rotated signatures',()=>{
 assert.equal(verifyPaymentWebhook(raw,headers(),key,now),true);
 assert.equal(verifyPaymentWebhook(raw+' ',headers(),key,now),false);
 const h=headers('wrong');h.set('tosspayments-webhook-signature',`v1:d3Jvbmc=, v1:${signature}`);
 assert.equal(verifyPaymentWebhook(raw,h,key,now),true);
});
test('missing secret, unsigned input, invalid base64 and expired transmission are rejected',()=>{
 assert.equal(verifyPaymentWebhook(raw,headers(),undefined,now),false);
 assert.equal(verifyPaymentWebhook(raw,new Headers(),key,now),false);
 assert.equal(verifyPaymentWebhook(raw,headers('!@#'),key,now),false);
 assert.equal(verifyPaymentWebhook(raw,headers(),key,now+300001),false);
 const h=headers();h.set('tosspayments-webhook-transmission-time','not-a-date');
 assert.equal(verifyPaymentWebhook(raw,h,key,now),false);
});
