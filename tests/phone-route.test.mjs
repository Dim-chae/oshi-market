import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const url = text => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const client = url(`export function createClient(url,key,options){const state=globalThis.__phoneRouteTest;state.clients.push({key,options});return key==='public-key'?{auth:{getUser:async()=>({data:{user:{id:'user-id'}},error:null})},rpc:async()=>({error:state.withdrawn?{message:'withdrawn'}:null})}:{rpc:async()=>{state.privilegedCalls++;return {data:true,error:null}}}}`);
const bounded = url(`export async function readBoundedText(request){return request.text()}`);
const security = url(`export function smsMode(){return 'live'};export function newCode(){return '123456'};export function normalizeMobile(p){return p};export function phoneDigest(){return 'digest'}`);
const send = url(`export async function sendCode(){globalThis.__phoneRouteTest.sends++}`);
let output=ts.transpileModule(readFileSync('src/app/api/phone/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
for(const [name,value] of [['@supabase/supabase-js',client],['@/lib/request-body',bounded],['@/lib/phone/security',security],['@/lib/phone/send',send]]) output=output.replace(new RegExp(`(['"])${name}\\1`),JSON.stringify(value));
const {POST}=await import(url(output));
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://db.test',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'public-key',SUPABASE_SERVICE_ROLE_KEY:'service-key',PHONE_HASH_SECRET:'x'.repeat(64)});
const request=(action='send')=>new Request('https://oshi.market/api/phone',{method:'POST',headers:{Origin:'https://oshi.market',Authorization:'Bearer user-token','Content-Type':'application/json'},body:JSON.stringify({action,phone:'01012345678',code:'123456'})});
test('phone API passes user authorization to withdrawal checks before privileged OTP operations',async()=>{
 globalThis.__phoneRouteTest={clients:[],privilegedCalls:0,sends:0,withdrawn:false};
 const response=await POST(request());
 assert.equal(response.status,200);
 assert.equal(globalThis.__phoneRouteTest.clients[0].options.global.headers.Authorization,'Bearer user-token');
 assert.equal(globalThis.__phoneRouteTest.sends,1);
});
test('withdrawn users cannot issue or verify codes using the service role',async()=>{
 globalThis.__phoneRouteTest={clients:[],privilegedCalls:0,sends:0,withdrawn:true};
 assert.equal((await POST(request())).status,403);
 assert.equal((await POST(request('verify'))).status,403);
 assert.equal(globalThis.__phoneRouteTest.privilegedCalls,0);
 assert.equal(globalThis.__phoneRouteTest.sends,0);
});
