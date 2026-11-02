import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../src/lib/payments/toss-test-client.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const {createTossTestClient,PaymentError}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const expected={paymentKey:'opaque/payment?key#test',orderId:'order-123',amount:12000};
const operationKey='confirm-operation-123';
const config={mode:'test',clientKey:'test_ck_fixture',secretKey:'test_sk_fixture'};
const done={...expected,totalAmount:expected.amount,currency:'KRW',status:'DONE',balanceAmount:12000,card:{number:'MUST_NOT_EXPOSE'},receipt:{url:'https://example.test/private'}};
const payment=(patch={})=>Response.json({...done,...patch});
const errorKind=kind=>e=>e instanceof PaymentError&&e.kind===kind;

test('disabled, missing, mixed and live credentials never reach HTTP',()=>{
 let calls=0;const request=async()=>{calls++;return payment();};
 for(const patch of [{mode:undefined},{mode:'live'},{clientKey:undefined},{secretKey:''},{clientKey:'live_ck_fixture'},{secretKey:'live_sk_fixture'},{clientKey:'test_gck_fixture'},{secretKey:'test_gsk_fixture'},{secretKey:'test_sk_fixture\r\nInjected'},{timeoutMs:0},{timeoutMs:31000}])assert.throws(()=>createTossTestClient({...config,...patch,request}),errorKind('configuration'));
 assert.equal(calls,0);
 assert.ok(createTossTestClient({...config,clientKey:'test_gck_fixture',secretKey:'test_gsk_fixture',request}));
});
test('confirmation uses exact endpoint, server expectation, no-store and stable idempotency; drops customer data',async()=>{
 const calls=[];const client=createTossTestClient({...config,request:async(url,options)=>{calls.push({url,options});return payment();}});
 assert.deepEqual(await client.confirm(expected,operationKey),{...expected,status:'DONE',balanceAmount:12000});
 assert.deepEqual(await client.confirm({...expected,privateInput:'MUST_NOT_EXPOSE'},operationKey),{...expected,status:'DONE',balanceAmount:12000});
 for(const {url,options}of calls){assert.equal(url,'https://api.tosspayments.com/v1/payments/confirm');assert.equal(options.method,'POST');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,`Basic ${Buffer.from('test_sk_fixture:').toString('base64')}`);assert.equal(options.headers['Idempotency-Key'],operationKey);assert.deepEqual(JSON.parse(options.body),expected);}
});
test('bad amounts, identifiers and idempotency values are blocked before requesting',async()=>{
 let calls=0;const client=createTossTestClient({...config,request:async()=>{calls++;return payment();}});
 for(const patch of [{amount:0},{amount:-1},{amount:1.1},{amount:NaN},{amount:Number.MAX_SAFE_INTEGER+1},{paymentKey:'.'},{paymentKey:'..'},{paymentKey:'a'.repeat(201)},{paymentKey:'key\n'},{orderId:undefined},{orderId:123456},{orderId:'short'},{orderId:'https://bad.test'},{orderId:'a'.repeat(65)}])await assert.rejects(client.confirm({...expected,...patch},operationKey),errorKind('invalid_input'));
 for(const key of [undefined, 123456, '', 'x'.repeat(301),'injected\r\nheader'])await assert.rejects(client.confirm(expected,key),errorKind('invalid_input'));
 assert.equal(calls,0);
});
test('success response must match key, order, amount, currency and confirmed state',async()=>{
 for(const patch of [{paymentKey:'different'},{orderId:'other-id'},{totalAmount:1},{currency:'USD'},{status:'WAITING_FOR_DEPOSIT'},{status:'IN_PROGRESS'},{status:'UNKNOWN'},{balanceAmount:-1},{balanceAmount:11999},{balanceAmount:12001}]){
 const client=createTossTestClient({...config,request:async()=>payment(patch)});await assert.rejects(client.confirm(expected,operationKey),errorKind('invalid_response'));
 }
});
test('lookup encodes opaque payment keys and revalidates ownership and totals',async()=>{
 const client=createTossTestClient({...config,request:async(url,options)=>{assert.equal(url,`https://api.tosspayments.com/v1/payments/${encodeURIComponent(expected.paymentKey)}`);assert.equal(options.method,'GET');assert.equal(options.headers['Idempotency-Key'],undefined);return payment();}});
 assert.deepEqual(await client.lookup(expected),{...expected,status:'DONE',balanceAmount:12000});
 const mismatch=createTossTestClient({...config,request:async()=>payment({orderId:'other-order'})});await assert.rejects(mismatch.lookup(expected),errorKind('invalid_response'));
});
test('full and partial cancellation send bounded explicit amounts and retain one operation key',async()=>{
 const client=createTossTestClient({...config,request:async(url,options)=>{
 assert.equal(url,`https://api.tosspayments.com/v1/payments/${encodeURIComponent(expected.paymentKey)}/cancel`);
 assert.equal(options.headers['Idempotency-Key'],'cancel-operation-123');const body=JSON.parse(options.body);assert.equal(body.cancelReason,'테스트 취소');
 return payment({status:body.cancelAmount===12000?'CANCELED':'PARTIAL_CANCELED',balanceAmount:12000-body.cancelAmount});}});
 for(const amount of [12000,3000])assert.equal((await client.cancel({...expected,status:'DONE',balanceAmount:12000},{amount,reason:'  테스트 취소  ',operationKey:'cancel-operation-123'})).balanceAmount,12000-amount);
});
test('invalid cancellations and over-refunds are blocked locally; incorrect refunded balance is rejected',async()=>{
 let calls=0;const client=createTossTestClient({...config,request:async()=>{calls++;return payment({status:'CANCELED',balanceAmount:0});}});
 const snapshot={...expected,status:'DONE',balanceAmount:12000},input={amount:3000,reason:'테스트 취소',operationKey:'cancel-123'};
 for(const patch of [{amount:0},{amount:-1},{amount:12001},{amount:1.1},{reason:''},{reason:'a'.repeat(201)},{reason:'secret\ntext'}])await assert.rejects(client.cancel(snapshot,{...input,...patch}),errorKind('invalid_input'));
 await assert.rejects(client.cancel({...snapshot,status:'CANCELED'},input),errorKind('invalid_input'));
 await assert.rejects(client.cancel({...snapshot,status:'PARTIAL_CANCELED',balanceAmount:2000},input),errorKind('invalid_input'));
 assert.equal(calls,0);
 await assert.rejects(client.cancel(snapshot,input),errorKind('invalid_response'));
});
test('non-success HTTP, including already-processing conflicts, requires reconciliation without automatic retry',async()=>{
 for(const status of [400,401,403,409,429,500,502]){
 let calls=0;const client=createTossTestClient({...config,request:async()=>{calls++;return new Response('private provider message test_sk_fixture',{status});}});
 await assert.rejects(client.confirm(expected,operationKey),errorKind('unknown_outcome'));assert.equal(calls,1);
 await assert.rejects(client.lookup(expected),errorKind('unavailable'));
 }
});
test('network and timeout errors redact underlying secrets and leave POST outcomes unknown',async()=>{
 for(const request of [async()=>{throw new Error('Authorization test_sk_fixture private data');},async(_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('private timeout')),{once:true}))]){
 const client=createTossTestClient({...config,request,timeoutMs:10});
 await assert.rejects(client.confirm(expected,operationKey),e=>{assert.equal(e.kind,'unknown_outcome');assert.equal(e.cause,undefined);assert.ok(!JSON.stringify(e).includes('test_sk_fixture'));assert.ok(!e.message.includes('private'));return true;});
 }
});
test('malformed or missing provider response cannot be mistaken for completed payment',async()=>{
 for(const response of [()=>new Response('not-json',{status:200}),()=>Response.json(null),()=>Response.json({})]){
 const client=createTossTestClient({...config,request:async()=>response()});
 await assert.rejects(client.confirm(expected,operationKey),e=>['unknown_outcome','invalid_response'].includes(e.kind));
 }
});
test('lookup retains only completed refund operation markers, amounts and transaction identifiers',async()=>{
 const key='00000000-0000-0000-0000-000000000123';
 const client=createTossTestClient({...config,request:async()=>payment({status:'PARTIAL_CANCELED',balanceAmount:9000,cancels:[
 {cancelReason:`oshi-refund:${key}`,cancelAmount:3000,transactionKey:'transaction-1',cancelStatus:'DONE',receiptKey:'PRIVATE'},
 {cancelReason:'private customer text',cancelAmount:1,transactionKey:'other',cancelStatus:'DONE'},
 {cancelReason:`oshi-refund:${key}`,cancelAmount:3000,transactionKey:'pending',cancelStatus:'PENDING'},
 ]})});
 const result=await client.lookup(expected);
 assert.deepEqual(result.refunds,[{operationKey:key,amount:3000,transactionKey:'transaction-1'}]);
 assert.ok(!JSON.stringify(result).includes('PRIVATE'));assert.ok(!JSON.stringify(result).includes('private customer'));
});
