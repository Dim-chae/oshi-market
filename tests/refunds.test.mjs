import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../src/lib/payments/refunds.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const {reconcileRefund}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const key='00000000-0000-0000-0000-000000000123';
function fixture() {
 const operation={id:'refund',sessionId:'session-123',paymentKey:'pg-key',paymentAmount:20000,amount:3000,state:'queued',operationKey:key,balanceBefore:20000};
 const calls=[];
 const evidence={operationKey:key,amount:3000,transactionKey:'pg-transaction'};
 const snapshot=(balance,refunds)=>({paymentKey:'pg-key',orderId:'session-123',amount:20000,status:balance===20000?'DONE':'PARTIAL_CANCELED',balanceAmount:balance,...(refunds?{refunds}:{})});
 const store=async(action,transactionKey)=>{calls.push([action,transactionKey]);if(action==='claim')operation.state='processing';if(action==='finish'){assert.equal(transactionKey,'pg-transaction');operation.state='done';}return {...operation};};
 const provider={lookup:async()=>snapshot(20000),cancel:async(s,input)=>{calls.push(input);return snapshot(17000,[evidence]);}};
 return {operation,calls,evidence,snapshot,store,provider};
}
test('refund persists claim before HTTP and applies only matching completed PG transaction',async()=>{
 const f=fixture();assert.equal((await reconcileRefund(f.store,f.provider)).state,'done');
 assert.deepEqual(f.calls.slice(0,2).map(x=>x[0]),['read','claim']);
 assert.equal(f.calls[2].reason,`oshi-refund:${key}`);assert.equal(f.calls[2].operationKey,key);
});
test('unknown cancellation preserves operation and matching PG transaction recovers without a second refund',async()=>{
 const f=fixture();f.provider.cancel=async()=>{throw Error('timeout');};
 await assert.rejects(reconcileRefund(f.store,f.provider));assert.equal(f.operation.state,'processing');
 f.provider.lookup=async()=>f.snapshot(17000,[f.evidence]);
 assert.equal((await reconcileRefund(f.store,f.provider)).state,'done');
});
test('balance change without operation evidence cannot be attributed or refunded again',async()=>{
 const f=fixture();let calls=0;f.provider.lookup=async()=>f.snapshot(17000);f.provider.cancel=async()=>{calls++;};
 await assert.rejects(reconcileRefund(f.store,f.provider));assert.equal(calls,0);assert.equal(f.operation.state,'processing');
});
test('wrong amount, operation key or balance cannot finish refund',async()=>{
 for(const patch of [{amount:1},{operationKey:'other'}]){
  const f=fixture();f.provider.cancel=async()=>f.snapshot(17000,[{...f.evidence,...patch}]);
  await assert.rejects(reconcileRefund(f.store,f.provider));assert.equal(f.operation.state,'processing');
 }
 const f=fixture();f.provider.cancel=async()=>f.snapshot(1,[f.evidence]);await assert.rejects(reconcileRefund(f.store,f.provider));
});
test('completed refund retry is inert and DB failure after refund is recovered from PG evidence',async()=>{
 const f=fixture();let fails=true;const store=async(a,k)=>{if(a==='finish'&&fails){fails=false;throw Error('DB offline');}return f.store(a,k);};
 await assert.rejects(reconcileRefund(store,f.provider));
 f.provider.lookup=async()=>f.snapshot(17000,[f.evidence]);assert.equal((await reconcileRefund(store,f.provider)).state,'done');
 f.provider.lookup=async()=>{throw Error('must not call');};assert.equal((await reconcileRefund(store,f.provider)).state,'done');
});
