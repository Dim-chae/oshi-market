import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {claimRefundPending,claimRefundMigrationSql,setupClaimRefund} from '../scripts/claim-refund-setup.mjs';
const pending={prerequisites:true,column_count:0,function_count:0,previous_ready:true,secure:false};
const ready={...pending,column_count:3,function_count:2,previous_ready:false,secure:true};
test('claim receipt setup refuses partial schema and altered existing or replacement wrappers',()=>{
 assert.equal(claimRefundPending(pending),true);assert.equal(claimRefundPending(ready),false);
 for(const state of [null,{...pending,prerequisites:false},{...pending,previous_ready:false},{...pending,column_count:1},{...ready,function_count:1},{...ready,secure:false}])assert.throws(()=>claimRefundPending(state));
 assert.match(claimRefundMigrationSql(),/pg_advisory_xact_lock\(74632,59\)/);
});
test('claim receipt setup applies once and rechecks; ambiguous writes are not retried',async()=>{
 const calls=[];const request=async(_,options)=>{calls.push(JSON.parse(options.body));return Response.json(calls.length===1?[pending]:calls.length===2?[]:[ready]);};
 assert.deepEqual(await setupClaimRefund({SUPABASE_ACCESS_TOKEN:'test'},'apply',request),{pending:false,applied:true});
 assert.deepEqual(calls.map(c=>c.read_only),[true,false,true]);
 assert.deepEqual(await setupClaimRefund({SUPABASE_ACCESS_TOKEN:'test'},'apply',async()=>Response.json([ready])),{pending:false,applied:false});
 let count=0;await assert.rejects(setupClaimRefund({SUPABASE_ACCESS_TOKEN:'test'},'apply',async()=>{if(++count===1)return Response.json([pending]);throw Error('lost');}),/inspect schema before retrying/);assert.equal(count,2);
});
test('claim receipt migration is prepared before its UI is deployed',()=>{
 const steps=parse(readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8')).jobs.deploy.steps;
 const index=steps.findIndex(s=>s.run==='node scripts/claim-refund-setup.mjs apply');
 assert.ok(index>steps.findIndex(s=>s.run==='node scripts/direct-checkout-setup.mjs apply'));
 assert.ok(index<steps.findIndex(s=>s.run==='npm run deploy'));
});
