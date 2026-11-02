import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {searchPending,searchMigrationSql,setupSearchDatabase,verifyPublicSearch} from '../scripts/listing-search-setup.mjs';
import {projectRef} from '../scripts/supabase-management.mjs';
const missing={prerequisites:true,object_count:0,secure:false},ready={prerequisites:true,object_count:1,secure:true};
const env={SUPABASE_ACCESS_TOKEN:'fixture-management-secret',NEXT_PUBLIC_SUPABASE_URL:`https://${projectRef}.supabase.co`,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'public-fixture'};
const ok=value=>new Response(JSON.stringify(value));
test('search setup rejects partial/unsafe schemas and wraps only 050 in a guarded transaction',()=>{
 assert.equal(searchPending(missing),true);assert.equal(searchPending(ready),false);
 for(const state of [null,{}, {...missing,prerequisites:false},{...missing,object_count:2},{...ready,secure:false}])assert.throws(()=>searchPending(state));
 const sql=searchMigrationSql();assert.match(sql,/pg_advisory_xact_lock\(74632,50\)/);assert.match(sql,/Search schema changed/);
 assert.equal((sql.match(/^begin;/gm)??[]).length,1);assert.equal((sql.match(/commit;/g)??[]).length,1);assert.ok(!sql.includes('test_payment')&&!sql.includes('trade_verification'));
});
test('inspect never writes and apply inspects before and after, skipping a completed retry',async()=>{
 const calls=[];const request=async(url,options)=>{assert.equal(url,`https://api.supabase.com/v1/projects/${projectRef}/database/query`);assert.equal(options.redirect,'error');const body=JSON.parse(options.body);calls.push(body);return ok(body.read_only?[calls.length===1?missing:ready]:[]);};
 assert.deepEqual(await setupSearchDatabase(env,'inspect',request),{pending:true,applied:false});assert.ok(calls.every(c=>c.read_only));calls.length=0;
 assert.deepEqual(await setupSearchDatabase(env,'apply',request),{pending:false,applied:true});assert.deepEqual(calls.map(c=>c.read_only),[true,false,true]);
 let count=0;assert.deepEqual(await setupSearchDatabase(env,'apply',async()=>{count++;return ok([ready]);}),{pending:false,applied:false});assert.equal(count,1);
});
test('lost responses never replay mutations automatically and errors do not disclose credentials',async()=>{
 let count=0;await assert.rejects(setupSearchDatabase(env,'apply',async()=>{count++;if(count===1)return ok([missing]);throw Error(env.SUPABASE_ACCESS_TOKEN);}),e=>!e.message.includes(env.SUPABASE_ACCESS_TOKEN)&&e.message.includes('inspect'));assert.equal(count,2);
 await assert.rejects(setupSearchDatabase(env,'apply',async()=>new Response(env.SUPABASE_ACCESS_TOKEN,{status:403})),e=>!e.message.includes(env.SUPABASE_ACCESS_TOKEN)&&e.message.includes('403'));
});
test('public readiness requires the intended project and an accessible search RPC returning an array',async()=>{
 assert.deepEqual(await verifyPublicSearch(env,async(url,options)=>{assert.equal(url,`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/search_listing_feed`);assert.equal(options.headers.apikey,env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);return ok([]);}),{publicListingSearchAccessible:true});
 await assert.rejects(verifyPublicSearch({...env,NEXT_PUBLIC_SUPABASE_URL:'https://other.test'},()=>assert.fail()));
 for(const response of [new Response('private',{status:404}),ok(null)])await assert.rejects(verifyPublicSearch(env,async()=>response));
});
test('activation is manual and main-only, with public search checked before app deployment',()=>{
 const workflow=parse(readFileSync(new URL('../.github/workflows/listing-search-setup.yml',import.meta.url),'utf8'));
 assert.equal(workflow.on.push,undefined);assert.deepEqual(workflow.on.workflow_dispatch.inputs.operation.options,['inspect','apply']);assert.equal(workflow.jobs.setup.if,"github.ref == 'refs/heads/main'");
 const step=workflow.jobs.setup.steps.find(s=>s.env?.SUPABASE_ACCESS_TOKEN);assert.deepEqual(Object.keys(step.env).sort(),['OPERATION','SUPABASE_ACCESS_TOKEN']);
 const steps=parse(readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8')).jobs.deploy.steps;
 assert.ok(steps.findIndex(s=>s.run==='node scripts/listing-search-setup.mjs verify-public')<steps.findIndex(s=>s.run==='npm run deploy'));
});
