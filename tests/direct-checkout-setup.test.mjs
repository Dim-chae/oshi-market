import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {directCheckoutPending,directCheckoutMigrationSql,setupDirectCheckout} from '../scripts/direct-checkout-setup.mjs';
const pending={prerequisites:true,function_exists:false,trigger_count:0,secure:false};
const ready={...pending,function_exists:true,trigger_count:2,secure:true};
test('direct-only checkout rejects partial, disabled or modified guards instead of overwriting them',()=>{
 assert.equal(directCheckoutPending(pending),true);assert.equal(directCheckoutPending(ready),false);
 for(const state of [null,{...pending,prerequisites:false},{...pending,function_exists:true},{...ready,trigger_count:1},{...ready,secure:false}])assert.throws(()=>directCheckoutPending(state));
 assert.match(directCheckoutMigrationSql(),/pg_advisory_xact_lock\(74632,58\)/);
});
test('direct checkout applies once, rechecks and does not repeat an ambiguous write',async()=>{
 const calls=[];const request=async(_,options)=>{calls.push(JSON.parse(options.body));return Response.json(calls.length===1?[pending]:calls.length===2?[]:[ready]);};
 assert.deepEqual(await setupDirectCheckout({SUPABASE_ACCESS_TOKEN:'test'},'apply',request),{pending:false,applied:true});
 assert.deepEqual(calls.map(c=>c.read_only),[true,false,true]);
 assert.deepEqual(await setupDirectCheckout({SUPABASE_ACCESS_TOKEN:'test'},'apply',async()=>Response.json([ready])),{pending:false,applied:false});
 let count=0;await assert.rejects(setupDirectCheckout({SUPABASE_ACCESS_TOKEN:'test'},'apply',async()=>{if(++count===1)return Response.json([pending]);throw Error('lost');}),/inspect schema before retrying/);assert.equal(count,2);
});
test('new payment guard is deployed after atomic checkout readiness and before the app',()=>{
 const steps=parse(readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8')).jobs.deploy.steps;
 const index=steps.findIndex(s=>s.run==='node scripts/direct-checkout-setup.mjs apply');
 assert.ok(index>steps.findIndex(s=>s.run==='node scripts/cart-order-setup.mjs apply'));
 assert.ok(index<steps.findIndex(s=>s.run==='npm run deploy'));
 assert.equal(steps[index].env.SUPABASE_ACCESS_TOKEN,'${{ secrets.SUPABASE_ACCESS_TOKEN }}');
});
