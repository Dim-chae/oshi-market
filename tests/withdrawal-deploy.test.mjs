import {test} from 'node:test';
import assert from 'node:assert/strict';
import {withdrawalPending,withdrawalMigrationSql,setupWithdrawal} from '../scripts/withdrawal-setup.mjs';
import {withdrawalSecrets,syncWithdrawalSecrets} from '../scripts/withdrawal-deploy.mjs';
test('withdrawal setup fails closed on partial schema and missing protections',()=>{
 assert.equal(withdrawalPending({prerequisites:true,object_count:0}),true);assert.equal(withdrawalPending({prerequisites:true,object_count:2,secure:true}),false);
 for(const value of [{},{prerequisites:false},{prerequisites:true,object_count:1},{prerequisites:true,object_count:2,secure:false}])assert.throws(()=>withdrawalPending(value));
 const sql=withdrawalMigrationSql();assert.match(sql,/begin;/);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/commit;$/);
});
test('withdrawal migration verifies after application and never retries a lost mutation response',async()=>{
 let calls=[];const pending={prerequisites:true,object_count:0},ready={prerequisites:true,object_count:2,secure:true,media_guard:true};
 const response=data=>({ok:true,json:async()=>data});
 assert.deepEqual(await setupWithdrawal({SUPABASE_ACCESS_TOKEN:'PRIVATE'},'apply',async(_url,options)=>{const body=JSON.parse(options.body);calls.push(body);return response(calls.length===1?[pending]:calls.length===3?[{...ready,media_guard:false}]:calls.length===5?[ready]:[]);}),{pending:false,mediaGuard:true,applied:true});
 assert.deepEqual(calls.map(c=>c.read_only),[true,false,true,false,true]);
 calls=[];await assert.rejects(()=>setupWithdrawal({SUPABASE_ACCESS_TOKEN:'PRIVATE'},'apply',async(_url,options)=>{const body=JSON.parse(options.body);calls.push(body);if(!body.read_only)throw Error('PRIVATE');return response([pending]);}),error=>!error.message.includes('PRIVATE'));assert.equal(calls.length,2);
});
test('withdrawal credential synchronization uses stdin, fixed Worker and no payment settings',()=>{
 assert.throws(()=>withdrawalSecrets({}));const env={SUPABASE_SERVICE_ROLE_KEY:'private-fixture-key',CLOUDFLARE_API_TOKEN:'cf',CLOUDFLARE_ACCOUNT_ID:'account'};
 syncWithdrawalSecrets(env,(_cmd,args,options)=>{assert.ok(!args.join(' ').includes(env.SUPABASE_SERVICE_ROLE_KEY));assert.deepEqual(args.slice(1),['secret','bulk','--name','oshi-market']);assert.deepEqual(JSON.parse(options.input),{SUPABASE_SERVICE_ROLE_KEY:env.SUPABASE_SERVICE_ROLE_KEY});assert.deepEqual(options.stdio,['pipe','pipe','pipe']);});
});

test('already applied withdrawal schema receives only the media completion migration',async()=>{let calls=[];const ready={prerequisites:true,object_count:2,secure:true};const result=await setupWithdrawal({SUPABASE_ACCESS_TOKEN:'PRIVATE'},'apply',async(_url,options)=>{const body=JSON.parse(options.body);calls.push(body);return {ok:true,json:async()=>calls.length===1?[{...ready,media_guard:false}]:calls.length===3?[{...ready,media_guard:true}]:[]};});assert.equal(result.mediaGuard,true);assert.deepEqual(calls.map(c=>c.read_only),[true,false,true]);assert.match(calls[1].query,/create function public.guard_withdrawal_media_completion/);assert.ok(!calls[1].query.includes('alter table public.sellers add column'));});
