import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {pendingMigrations,migrationSql,setupPaymentDatabase,checkPaymentCredentials,projectRef} from '../scripts/payment-setup.mjs';

const missing={prerequisites:true,table_0:false,function_0:false,table_1:false,function_1:false};
const ready={prerequisites:true,table_0:true,function_0:true,table_1:true,function_1:true,secure_0:true,secure_1:true};
const env={SUPABASE_ACCESS_TOKEN:'fixture-management-secret',TOSS_CLIENT_KEY:'test_ck_fixture',TOSS_SECRET_KEY:'test_sk_fixture',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_fixture'};
const ok=value=>new Response(JSON.stringify(value),{status:200});

test('schema inspection skips applied migrations and refuses missing prerequisites or partial schemas',()=>{
 assert.equal(pendingMigrations(missing).length,2);
 assert.deepEqual(pendingMigrations(ready),[]);
 assert.deepEqual(pendingMigrations({...missing,table_0:true,function_0:true,secure_0:true}),['048_payment_refunds.sql']);
 for(const state of [null,{}, {...missing,prerequisites:false},{...missing,table_0:true},{...missing,table_1:true,function_1:true},{...ready,secure_1:false}])assert.throws(()=>pendingMigrations(state));
});
test('apply combines allowlisted migrations into one guarded transaction',()=>{
 const sql=migrationSql(pendingMigrations(missing));
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/Payment schema changed/);
 assert.equal((sql.match(/^begin;/gm)??[]).length,1);
 assert.equal((sql.match(/^\s*commit;/gm)??[]).length,1);
 assert.ok(!sql.includes('trade_verification'));
 for(const pending of [[],['044_trade_verification.sql'],['048_payment_refunds.sql','047_test_payment_sessions.sql']])assert.throws(()=>migrationSql(pending));
});
test('inspect never writes; apply rechecks schema and retry skips an already committed response',async()=>{
 const calls=[];
 const request=async(url,options)=>{
  assert.equal(url,`https://api.supabase.com/v1/projects/${projectRef}/database/query`);
  assert.equal(options.redirect,'error');
  const body=JSON.parse(options.body);calls.push(body);
  if(body.read_only)return ok([calls.length===1?missing:ready]);
  return ok([]);
 };
 assert.equal((await setupPaymentDatabase(env,'inspect',request)).pending.length,2);
 assert.ok(calls.every(call=>call.read_only));calls.length=0;
 assert.equal((await setupPaymentDatabase(env,'apply',request)).applied.length,2);
 assert.deepEqual(calls.map(call=>call.read_only),[true,false,true]);
 let retryCalls=0;
 assert.deepEqual((await setupPaymentDatabase(env,'apply',async()=>{retryCalls++;return ok([ready]);})).applied,[]);
 assert.equal(retryCalls,1);
});
test('network and provider errors never expose credentials or external response bodies',async()=>{
 await assert.rejects(setupPaymentDatabase(env,'apply',async()=>new Response('private body with '+env.SUPABASE_ACCESS_TOKEN,{status:403})),error=>!error.message.includes(env.SUPABASE_ACCESS_TOKEN)&&error.message.includes('403'));
 await assert.rejects(setupPaymentDatabase(env,'apply',async()=>{throw Error(env.SUPABASE_ACCESS_TOKEN);}),error=>!error.message.includes(env.SUPABASE_ACCESS_TOKEN));
 await assert.rejects(checkPaymentCredentials(env,async()=>new Response(JSON.stringify({code:env.TOSS_SECRET_KEY}),{status:401})),error=>!error.message.includes(env.TOSS_SECRET_KEY));
});
test('a rejected Toss probe still checks Supabase and only reports public error identifiers',async()=>{
 let calls=0;
 await assert.rejects(checkPaymentCredentials(env,async()=>{
  calls++;
  return calls===1?new Response(JSON.stringify({code:'FORBIDDEN_REQUEST',message:'private provider response'}),{status:403}):ok([]);
 }),error=>error.message.includes('FORBIDDEN_REQUEST')&&error.message.includes('Supabase private table access passed')&&!error.message.includes('private provider response'));
 assert.equal(calls,2);
});
test('a nonstandard 403 is compared with an unauthenticated request without forwarding keys',async()=>{
 let calls=0;
 await assert.rejects(checkPaymentCredentials(env,async(url,options)=>{
  calls++;
  if(calls<=2){
   if(calls===2)assert.equal(options.headers,undefined);
   return new Response('private access-denied page',{status:403});
  }
  assert.match(url,/supabase\.co/);return ok([]);
 }),error=>error.message.includes('unauthenticated probe HTTP 403')&&!error.message.includes('private access-denied page'));
 assert.equal(calls,3);
});
test('credential probe only reads a nonexistent Toss order and an empty private Supabase table',async()=>{
 const calls=[];
 const result=await checkPaymentCredentials(env,async(url,options)=>{
  calls.push({url,options});
  return calls.length===1?new Response(JSON.stringify({code:'NOT_FOUND_PAYMENT'}),{status:404}):ok([]);
 });
 assert.equal(result.tossSecretAuthenticated,true);
 assert.equal(result.supabasePrivateTableAccessible,true);
 assert.equal(calls.length,2);
 assert.ok(calls.every(call=>!call.options.method || call.options.method==='GET'));
 assert.match(calls[1].url,/limit=0$/);
 assert.equal(calls[1].options.headers.apikey,env.SUPABASE_SERVICE_ROLE_KEY);
 assert.equal(calls[1].options.headers.Authorization,undefined);
 let network=0;
 await assert.rejects(checkPaymentCredentials({...env,TOSS_SECRET_KEY:'live_sk_fixture'},async()=>{network++;}));
 assert.equal(network,0);
});
test('setup workflow is manual, main-only, serialized and does not expose secrets in command arguments',()=>{
 const workflow=parse(readFileSync(new URL('../.github/workflows/payment-setup.yml',import.meta.url),'utf8'));
 assert.deepEqual(Object.keys(workflow.on),['workflow_dispatch']);
 assert.equal(workflow.jobs.setup.if,"github.ref == 'refs/heads/main'");
 assert.equal(workflow.concurrency['cancel-in-progress'],false);
 assert.deepEqual(workflow.permissions,{contents:'read'});
 assert.equal(workflow.jobs.setup.steps.at(-1).run,'node scripts/payment-setup.mjs "$OPERATION"');
});
