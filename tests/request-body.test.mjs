import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source=readFileSync(new URL('../src/lib/request-body.ts',import.meta.url),'utf8');
const compile=async text=>import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText).toString('base64')}`);
const {readBoundedText,RequestBodyTooLargeError}=await compile(source);
function streamed(chunks,headers={}) {
 let reads=0,cancelled=false;
 const body=new ReadableStream({
  pull(controller){if(reads===chunks.length)controller.close();else controller.enqueue(chunks[reads++]);},
  cancel(){cancelled=true;},
 },{highWaterMark:0});
 const request=new Request('https://fixture.test',{method:'POST',body,duplex:'half',headers});
 request.text=()=>{throw Error('must not buffer the whole body');};
 return {request,state:()=>({reads,cancelled})};
}
test('byte boundary accepts exact UTF-8 including split characters without changing signed text',async()=>{
 const text='{"내용":"가🙂"}\r\n',bytes=new TextEncoder().encode(text);
 const f=streamed(Array.from(bytes,b=>Uint8Array.of(b)));
 assert.equal(await readBoundedText(f.request,bytes.length),text);
 assert.equal(await readBoundedText(new Request('https://fixture.test'),0),'');
});
test('missing or understated length cannot bypass the byte limit and cancels unread input',async()=>{
 for(const headers of [{},{'content-length':'1'}]){
  const f=streamed([new Uint8Array(4),new Uint8Array(4),new Uint8Array(4)],headers);
  await assert.rejects(()=>readBoundedText(f.request,7),RequestBodyTooLargeError);
  assert.deepEqual(f.state(),{reads:2,cancelled:true});
 }
});
test('declared excessive length is refused before consuming the stream',async()=>{
 const f=streamed([new Uint8Array(8)],{'content-length':'8'});
 await assert.rejects(()=>readBoundedText(f.request,7),RequestBodyTooLargeError);
 assert.deepEqual(f.state(),{reads:0,cancelled:true});
});
test('stream failure is propagated and releases its reader lock',async()=>{
 const body=new ReadableStream({start(c){c.error(Error('stream failed'));}});
 const r=new Request('https://fixture.test',{method:'POST',body,duplex:'half'});
 await assert.rejects(()=>readBoundedText(r,8),/stream failed/);
 assert.equal(r.body.locked,false);
});

test('webhook cancels oversized unsigned input before signature checks or privileged service calls',async()=>{
 let checks=0,calls=0;
 globalThis.__bodyWebhook={createClient:()=>{calls++;throw Error('must not contact database');},verifyPaymentWebhook:()=>{checks++;return true;}};
 const route=readFileSync(new URL('../src/app/api/payments/webhook/route.ts',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
 const {POST}=await compile(source+'\nconst {createClient,verifyPaymentWebhook}=globalThis.__bodyWebhook;\n'+route);
 const saved={PAYMENTS_MODE:process.env.PAYMENTS_MODE,SUPABASE_SERVICE_ROLE_KEY:process.env.SUPABASE_SERVICE_ROLE_KEY};
 try {
  process.env.PAYMENTS_MODE='test';process.env.SUPABASE_SERVICE_ROLE_KEY='fixture';
  const f=streamed([new Uint8Array(32768),new Uint8Array(32768),new Uint8Array(1),new Uint8Array(1)]);
  const result=await POST(f.request);
  assert.equal(result.status,413);assert.equal(checks,0);assert.equal(calls,0);
  assert.deepEqual(f.state(),{reads:3,cancelled:true});
  const normal=await POST(new Request('https://fixture.test',{method:'POST',body:'{"eventType":"ignored"}'}));
  assert.equal(normal.status,200);assert.equal(checks,1);assert.equal(calls,0);
 }finally{
  for(const [key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  delete globalThis.__bodyWebhook;
 }
});
