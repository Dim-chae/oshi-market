import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
let source=readFileSync(new URL('../src/app/api/payments/refunds/route.ts',import.meta.url),'utf8').replace(/import .*?;\n/g,'');
source=readFileSync(new URL('../src/lib/request-body.ts',import.meta.url),'utf8')+'\n'+source;
source='const {createClient,processRefund}=globalThis.__refundRoute;\n'+source;
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const savedMode=process.env.PAYMENTS_MODE,savedKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
process.env.PAYMENTS_MODE='test';process.env.SUPABASE_SERVICE_ROLE_KEY='fixture-private-service-key';
after(()=>{if(savedMode===undefined)delete process.env.PAYMENTS_MODE;else process.env.PAYMENTS_MODE=savedMode;if(savedKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=savedKey;delete globalThis.__refundRoute;});
const orderId='00000000-0000-0000-0000-000000000100';
async function fixture({authenticated=true,visible=true,withdrawn=false}={}) {
 const calls=[],processed=[];
 globalThis.__refundRoute={
 createClient:(_url,key,options)=>{
  calls.push({key,options});
  const builder={select:()=>builder,eq:(field,value)=>{calls.push({field,value});return builder;},neq:()=>builder,limit:async()=>({data:[{id:'owned-refund'}],error:null}),maybeSingle:async()=>({data:visible?{id:orderId}:null,error:null})};
  return {auth:{getUser:async()=>({data:{user:authenticated?{id:'verified-user'}:null},error:null})},rpc:async()=>({data:null,error:withdrawn?{code:'42501'}:null}),from:()=>builder};
 },processRefund:async(_db,id)=>{processed.push(id);},
 };
 const {POST}=await import(`data:text/javascript;base64,${Buffer.from(js+'\n//'+Math.random()).toString('base64')}`);
 const invoke=(headers={})=>POST(new Request('https://oshi.market/api/payments/refunds',{method:'POST',headers:{Origin:'https://oshi.market',Authorization:'Bearer user-token',...headers},body:JSON.stringify({orderId})}));
 return {calls,processed,invoke};
}
test('cross-site or anonymous refund requests never contact provider',async()=>{
 const f=await fixture();assert.equal((await f.invoke({Origin:'https://other.test'})).status,403);
 assert.equal((await f.invoke({Authorization:''})).status,401);assert.deepEqual(f.calls,[]);assert.deepEqual(f.processed,[]);
});
test('invalid identity or an order hidden by RLS cannot reach service-role refund processing',async()=>{
 for(const options of [{authenticated:false},{visible:false}]){
  const f=await fixture(options);const response=await f.invoke();assert.ok([401,404].includes(response.status));
  assert.deepEqual(f.processed,[]);assert.ok(!f.calls.some(x=>x.key==='fixture-private-service-key'));
 }
});
test('verified order party processes only its order queue and receives no private payment identifiers',async()=>{
 const f=await fixture();const response=await f.invoke();assert.equal(response.status,200);
 assert.equal(f.calls[0].options.global.headers.Authorization,'Bearer user-token');
 assert.ok(f.calls.some(x=>x.field==='order_id'&&x.value===orderId));assert.deepEqual(f.processed,['owned-refund']);
 assert.deepEqual(await response.json(),{ok:true});assert.equal(response.headers.get('cache-control'),'no-store');
});
test('oversized refund input cannot reach the service queue',async()=>{
 const f=await fixture();const response=await f.invoke({'Content-Length':'1025'});
 assert.equal(response.status,409);assert.deepEqual(f.processed,[]);
 assert.ok(!f.calls.some(call=>call.key==='fixture-private-service-key'));
});

test('withdrawn accounts cannot reach service refund processing with a cached auth identity',async()=>{const f=await fixture({withdrawn:true});assert.equal((await f.invoke()).status,403);assert.deepEqual(f.processed,[]);assert.ok(!f.calls.some(call=>call.key==='fixture-private-service-key'));});
