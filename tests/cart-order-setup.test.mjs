import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {cartOrderPending,cartOrderMigrationSql,setupCartOrders} from '../scripts/cart-order-setup.mjs';
const pending={prerequisites:true,table_exists:false,function_exists:false,secure:false};
const ready={...pending,table_exists:true,function_exists:true,secure:true};
test('cart readiness refuses partial or changed schemas and preserves verification gates',()=>{
 assert.equal(cartOrderPending(pending),true);assert.equal(cartOrderPending(ready),false);
 for(const state of [null,{...pending,prerequisites:false},{...pending,table_exists:true},{...ready,secure:false}])assert.throws(()=>cartOrderPending(state));
 assert.match(cartOrderMigrationSql(),/pg_advisory_xact_lock\(74632,57\)/);
 assert.doesNotMatch(cartOrderMigrationSql(),/trade_verification|identity_verifications/);
});
test('setup inspects, applies once and verifies; lost mutation responses are not blindly retried',async()=>{
 const calls=[];const request=async(_,options)=>{calls.push(JSON.parse(options.body));return Response.json(calls.length===1?[pending]:calls.length===2?[]:[ready]);};
 assert.deepEqual(await setupCartOrders({SUPABASE_ACCESS_TOKEN:'test'},'apply',request),{pending:false,applied:true});
 assert.deepEqual(calls.map(c=>c.read_only),[true,false,true]);
 assert.deepEqual(await setupCartOrders({SUPABASE_ACCESS_TOKEN:'test'},'inspect',async()=>Response.json([pending])),{pending:true,applied:false});
 assert.deepEqual(await setupCartOrders({SUPABASE_ACCESS_TOKEN:'test'},'apply',async()=>Response.json([ready])),{pending:false,applied:false});
 let count=0;await assert.rejects(setupCartOrders({SUPABASE_ACCESS_TOKEN:'test'},'apply',async()=>{if(++count===1)return Response.json([pending]);throw Error('lost');}),/inspect schema before retrying/);assert.equal(count,2);
});
test('deployment checks atomic checkout schema before publishing its caller',()=>{
 const workflow=parse(readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8'));
 const steps=workflow.jobs.deploy.steps,index=steps.findIndex(s=>s.run==='node scripts/cart-order-setup.mjs apply');
 assert.ok(index>=0&&index<steps.findIndex(s=>s.run==='npm run deploy'));
 assert.equal(steps[index].env.SUPABASE_ACCESS_TOKEN,'${{ secrets.SUPABASE_ACCESS_TOKEN }}');
});
