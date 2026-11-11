import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
let source=readFileSync(new URL('../src/app/api/payments/route.ts',import.meta.url),'utf8');
source=source.replace(/import .*?;\n/g,'');
source=readFileSync(new URL('../src/lib/request-body.ts',import.meta.url),'utf8')+'\n'+source;
source='const {createClient,getTossTestClient,operatePayment}=globalThis.__paymentRoute;\n'+source;
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const old=process.env.TOSS_CLIENT_KEY,oldService=process.env.SUPABASE_SERVICE_ROLE_KEY;
process.env.TOSS_CLIENT_KEY='test_ck_fixture';process.env.SUPABASE_SERVICE_ROLE_KEY='fixture-only-service-key';
after(()=>{if(old===undefined)delete process.env.TOSS_CLIENT_KEY;else process.env.TOSS_CLIENT_KEY=old;if(oldService===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldService;delete globalThis.__paymentRoute;});
async function fixture({authenticated=true,withdrawn=false}={}) {
 const calls=[];
 globalThis.__paymentRoute={
 createClient:(_url,key,options)=>({auth:{getUser:async(token)=>({data:{user:authenticated?{id:'verified-buyer'}:null},error:null})},rpc:async(name,args)=>{calls.push({key,options,name,args});if(name==='check_withdrawal_access')return {data:null,error:withdrawn?{code:'42501'}:null};return {data:name==='begin_test_payment'?'00000000-0000-0000-0000-000000000246':{id:'session',state:'ready',amount:14214,paymentKey:'PRIVATE_PAYMENT_KEY',confirmKey:'PRIVATE_OPERATION_KEY'},error:null};}}),
 getTossTestClient:()=>({}),operatePayment:async(store)=>store('read'),
 };
 const {POST}=await import(`data:text/javascript;base64,${Buffer.from(js+'\n//'+Math.random()).toString('base64')}`);
 const invoke=(body={},headers={})=>POST(new Request('https://oshi.market/api/payments',{method:'POST',headers:{Origin:'https://oshi.market',Authorization:'Bearer test-token','Content-Type':'application/json',...headers},body:JSON.stringify(body)}));
 return {calls,invoke};
}
test('cross-site and missing bearer requests never read or mutate payment data',async()=>{
 const f=await fixture();assert.equal((await f.invoke({}, {Origin:'https://other.test'})).status,403);
 assert.equal((await f.invoke({}, {Authorization:''})).status,401);assert.deepEqual(f.calls,[]);
});
test('server verifies user rather than trusting bearer presence or submitted buyer',async()=>{
 const f=await fixture({authenticated:false});assert.equal((await f.invoke({action:'read',id:'00000000-0000-0000-0000-000000000246'})).status,401);assert.deepEqual(f.calls,[]);
});
test('new safe payments are rejected before database or provider operations',async()=>{
 const f=await fixture();const response=await f.invoke({action:'begin',buyer:'attacker',requestId:'request',groups:[]});
 assert.equal(response.status,410);assert.deepEqual(f.calls,[]);
 assert.equal(response.headers.get('cache-control'),'no-store');
});
test('existing payment sessions retain verified buyer access without exposing private keys',async()=>{
 const f=await fixture();const response=await f.invoke({action:'read',id:'00000000-0000-0000-0000-000000000246'});
 assert.equal(response.status,200);assert.equal(f.calls[0].name,'check_withdrawal_access');
 assert.equal(f.calls[1].args.p_buyer,'verified-buyer');
 const text=await response.text();assert.ok(!text.includes('PRIVATE'));assert.ok(!text.includes('fixture-only-service-key'));
});
test('unknown operations and malformed session ids cannot reach financial RPCs',async()=>{
 const f=await fixture();assert.equal((await f.invoke({action:'confirmed',id:'00000000-0000-0000-0000-000000000246'})).status,409);
 assert.equal((await f.invoke({action:'read',id:'bad'})).status,409);assert.ok(f.calls.every(call=>call.name==='check_withdrawal_access'));
});
test('oversized multibyte payment body never reaches financial RPCs',async()=>{
 const f=await fixture();
 const response=await f.invoke({action:'begin',groups:[],note:'가'.repeat(22000)},{'Content-Length':'1'});
 assert.equal(response.status,409);
 assert.deepEqual(f.calls,[]);
});
test('scheduler rejects absent, short or wrong secrets before contacting DB or PG',async()=>{
 let calls=0;
 globalThis.__paymentScheduler={createClient:()=>{calls++;},getTossTestClient:()=>{calls++;},operatePayment:()=>{calls++;}};
 let schedulerSource=readFileSync(new URL('../src/app/api/payments/reconcile/route.ts',import.meta.url),'utf8').replace(/import .*?;\n/g,'');
 schedulerSource='const {createClient,getTossTestClient,operatePayment}=globalThis.__paymentScheduler;\n'+schedulerSource;
 const output=ts.transpileModule(schedulerSource,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
 const {POST}=await import(`data:text/javascript;base64,${Buffer.from(output).toString('base64')}`);
 const before=process.env.PAYMENTS_RECONCILE_SECRET;
 try {
  for(const secret of [undefined,'short','fixture-reconcile-secret-with-32-chars']){
   if(secret===undefined)delete process.env.PAYMENTS_RECONCILE_SECRET;else process.env.PAYMENTS_RECONCILE_SECRET=secret;
   const response=await POST(new Request('https://oshi.market/api/payments/reconcile',{method:'POST',headers:{Authorization:'Bearer wrong'}}));
   assert.equal(response.status,401);
  }
  assert.equal(calls,0);
 }finally{if(before===undefined)delete process.env.PAYMENTS_RECONCILE_SECRET;else process.env.PAYMENTS_RECONCILE_SECRET=before;delete globalThis.__paymentScheduler;}
});

test('withdrawn accounts cannot use a previously valid token for service payment operations',async()=>{const f=await fixture({withdrawn:true});assert.equal((await f.invoke({action:'read',id:'00000000-0000-0000-0000-000000000246'})).status,403);assert.deepEqual(f.calls.map(call=>call.name),['check_withdrawal_access']);});
