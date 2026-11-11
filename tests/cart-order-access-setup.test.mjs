import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {cartAccessPending,cartAccessMigrationSql,setupCartAccess} from '../scripts/cart-order-access-setup.mjs';
const pending={table_exists:true,prerequisites:true,policy_count:0,trigger_count:0,secure:false};
const ready={...pending,policy_count:1,trigger_count:1,secure:true};
test('cart access setup only repairs the wholly missing 057 guards and rejects unknown partial definitions',()=>{
 assert.equal(cartAccessPending({table_exists:false}),false);assert.equal(cartAccessPending(pending),true);assert.equal(cartAccessPending(ready),false);
 for(const state of [null,{...pending,prerequisites:false},{...pending,policy_count:1},{...ready,secure:false}])assert.throws(()=>cartAccessPending(state));
 assert.match(cartAccessMigrationSql(),/pg_advisory_xact_lock\(74632,60\)/);
});
test('cart access setup checks before and after applying and does not retry an ambiguous mutation',async()=>{
 const calls=[];const request=async(_,options)=>{calls.push(JSON.parse(options.body));return Response.json(calls.length===1?[pending]:calls.length===2?[]:[ready]);};
 assert.deepEqual(await setupCartAccess({SUPABASE_ACCESS_TOKEN:'test'},'apply',request),{pending:false,applied:true});
 assert.deepEqual(calls.map(c=>c.read_only),[true,false,true]);
 let count=0;await assert.rejects(setupCartAccess({SUPABASE_ACCESS_TOKEN:'test'},'apply',async()=>{if(++count===1)return Response.json([pending]);throw Error('lost');}),/inspect schema before retrying/);assert.equal(count,2);
});
test('cart guards are prepared before the global withdrawal gate and rechecked after initial cart schema preparation',()=>{
 const steps=parse(readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8')).jobs.deploy.steps;
 const positions=steps.flatMap((s,i)=>s.run==='node scripts/cart-order-access-setup.mjs apply'?[i]:[]);
 assert.equal(positions.length,2);assert.ok(positions[0]<steps.findIndex(s=>s.run==='node scripts/withdrawal-setup.mjs apply'));
 assert.ok(positions[1]>steps.findIndex(s=>s.run==='node scripts/cart-order-setup.mjs apply'));
 assert.ok(positions[1]<steps.findIndex(s=>s.run==='npm run deploy'));
});
