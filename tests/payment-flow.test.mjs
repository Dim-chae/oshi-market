import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../src/lib/payments/flow.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const {operatePayment}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
function fixture(state='ready') {
 const s={id:'order-123',state,amount:12000,paymentKey:state==='ready'?null:'pg-key',confirmKey:'confirm-123',cancelKey:'cancel-123'};
 const calls=[];
 const store=async(action,key)=>{calls.push(action);if(action==='confirm'){s.paymentKey=key;if(s.state==='ready')s.state='confirming';}if(action==='confirmed')s.state='confirmed';if(action==='cancel')s.state=s.state==='ready'?'cancelled':'cancelling';if(['cancelled','failed'].includes(action))s.state='cancelled';return {...s};};
 const snapshot=(status='DONE')=>({paymentKey:'pg-key',orderId:s.id,amount:s.amount,status,balanceAmount:status==='CANCELED'?0:s.amount});
 const provider={confirm:async(e,k)=>{calls.push(['confirm',e,k]);return snapshot();},lookup:async()=>{calls.push('lookup');return snapshot();},cancel:async(e,i)=>{calls.push(['cancel',i]);return snapshot('CANCELED');}};
 return {s,calls,store,provider,snapshot};
}
test('approval claims stable keys before PG, then persists verified approval',async()=>{
 const f=fixture();assert.equal((await operatePayment(f.store,f.provider,'confirm','pg-key',12000)).state,'confirmed');
 assert.deepEqual(f.calls.slice(0,2),['read','confirm']);assert.equal(f.calls[2][2],'confirm-123');
 assert.equal(f.calls.at(-1),'confirmed');
});
test('tampered amount never claims or reaches provider',async()=>{const f=fixture();await assert.rejects(operatePayment(f.store,f.provider,'confirm','pg-key',1));assert.deepEqual(f.calls,['read']);});
test('approval network failure preserves reservation and recovers via lookup without duplicate approval',async()=>{
 const f=fixture();f.provider.confirm=async()=>{throw Error('timeout');};
 await assert.rejects(operatePayment(f.store,f.provider,'confirm','pg-key',12000));assert.equal(f.s.state,'confirming');
 assert.equal((await operatePayment(f.store,f.provider,'read')).state,'confirmed');assert.equal(f.calls.filter(x=>x==='lookup').length,1);
});
test('PG approved but DB write failed is recovered by read',async()=>{
 const f=fixture();let fail=true;const store=async(a,k)=>{if(a==='confirmed'&&fail){fail=false;throw Error('db unavailable');}return f.store(a,k);};
 await assert.rejects(operatePayment(store,f.provider,'confirm','pg-key',12000));
 assert.equal(f.s.state,'confirming');assert.equal((await operatePayment(store,f.provider,'read')).state,'confirmed');
});
test('unknown lookup leaves approval reserved; verified terminal failure releases',async()=>{
 const f=fixture('confirming');f.provider.lookup=async()=>{throw Error('offline');};
 await assert.rejects(operatePayment(f.store,f.provider,'cancel'));assert.equal(f.s.state,'confirming');
 f.provider.lookup=async()=>f.snapshot('ABORTED');assert.equal((await operatePayment(f.store,f.provider,'read')).state,'cancelled');
});
test('never-submitted cancellation makes no provider request',async()=>{const f=fixture();assert.equal((await operatePayment(f.store,f.provider,'cancel')).state,'cancelled');assert.deepEqual(f.calls,['read','cancel']);});
test('refund timeout retains cancellation key; lookup recovers successful refund without cancelling twice',async()=>{
 const f=fixture('confirmed');f.provider.cancel=async(_s,i)=>{assert.equal(i.operationKey,'cancel-123');throw Error('timeout');};
 await assert.rejects(operatePayment(f.store,f.provider,'cancel'));assert.equal(f.s.state,'cancelling');
 f.provider.lookup=async()=>f.snapshot('CANCELED');assert.equal((await operatePayment(f.store,f.provider,'read')).state,'cancelled');
});
test('repeated confirmed callback does not reapprove; repeated cancelled reads are inert',async()=>{
 const f=fixture('confirmed');await operatePayment(f.store,f.provider,'confirm','pg-key',12000);assert.deepEqual(f.calls,['read','confirm']);
 f.s.state='cancelled';f.calls.length=0;await operatePayment(f.store,f.provider,'read');assert.deepEqual(f.calls,['read']);
});
test('a late success callback for a fully refunded session displays cancellation without reapproval',async()=>{
 const f=fixture('cancelled');assert.equal((await operatePayment(f.store,f.provider,'confirm','pg-key',12000)).state,'cancelled');assert.deepEqual(f.calls,['read']);
});
test('repeated full cancellation after per-order refunds is an inert terminal read',async()=>{
 const f=fixture('cancelled');assert.equal((await operatePayment(f.store,f.provider,'cancel')).state,'cancelled');assert.deepEqual(f.calls,['read']);
});
