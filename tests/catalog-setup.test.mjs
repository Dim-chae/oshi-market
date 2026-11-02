import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {catalogPending,catalogMigrationSql,setupCatalogDatabase,verifyPublicCatalog,projectRef} from '../scripts/catalog-setup.mjs';
const missing={prerequisites:true,object_count:0,secure:false};
const ready={prerequisites:true,object_count:11,secure:true};
const env={SUPABASE_ACCESS_TOKEN:'fixture-management-secret',NEXT_PUBLIC_SUPABASE_URL:`https://${projectRef}.supabase.co`,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'public-fixture'};
const ok=rows=>new Response(JSON.stringify(rows));

test('catalog inspection refuses partial, unauthorized and missing prerequisite states',()=>{
 assert.equal(catalogPending(missing),true);assert.equal(catalogPending(ready),false);
 for(const state of [null,{}, {...missing,prerequisites:false},{...missing,object_count:1},{...ready,secure:false}])assert.throws(()=>catalogPending(state));
 const sql=catalogMigrationSql();assert.match(sql,/pg_advisory_xact_lock\(74632,49\)/);assert.match(sql,/Catalog schema changed/);
 assert.equal((sql.match(/^begin;/gm)??[]).length,1);assert.equal((sql.match(/commit;/g)??[]).length,1);
 assert.ok(!sql.includes('test_payment')&&!sql.includes('trade_verification'));
});
test('inspect is read-only; apply rechecks before and after and an already applied schema is skipped',async()=>{
 const calls=[];const request=async(url,options)=>{
  assert.equal(url,`https://api.supabase.com/v1/projects/${projectRef}/database/query`);assert.equal(options.redirect,'error');
  const body=JSON.parse(options.body);calls.push(body);
  return ok(body.read_only?[calls.length===1?missing:ready]:[]);
 };
 assert.deepEqual(await setupCatalogDatabase(env,'inspect',request),{pending:true,applied:false});assert.ok(calls.every(c=>c.read_only));calls.length=0;
 assert.deepEqual(await setupCatalogDatabase(env,'apply',request),{pending:false,applied:true});assert.deepEqual(calls.map(c=>c.read_only),[true,false,true]);
 let skips=0;assert.deepEqual(await setupCatalogDatabase(env,'apply',async()=>{skips++;return ok([ready]);}),{pending:false,applied:false});assert.equal(skips,1);
});
test('response loss never automatically replays a mutation and errors exclude secrets and external response bodies',async()=>{
 let calls=0;await assert.rejects(setupCatalogDatabase(env,'apply',async()=>{calls++;if(calls===1)return ok([missing]);throw Error(env.SUPABASE_ACCESS_TOKEN);}),error=>!error.message.includes(env.SUPABASE_ACCESS_TOKEN)&&error.message.includes('inspect'));
 assert.equal(calls,2);
 await assert.rejects(setupCatalogDatabase(env,'apply',async()=>new Response('private '+env.SUPABASE_ACCESS_TOKEN,{status:403})),error=>!error.message.includes(env.SUPABASE_ACCESS_TOKEN)&&error.message.includes('403'));
 await assert.rejects(setupCatalogDatabase(env,'apply',async()=>ok([null])));
});
test('public readiness verifies the configured project and requires the deployed search RPC',async()=>{
 assert.deepEqual(await verifyPublicCatalog(env,async(url,options)=>{assert.equal(url,`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/search_catalog`);assert.equal(options.headers.apikey,env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);assert.equal(options.redirect,'error');return ok([]);}),{publicCatalogAccessible:true});
 await assert.rejects(verifyPublicCatalog({...env,NEXT_PUBLIC_SUPABASE_URL:'https://other.test'},()=>assert.fail('unexpected request')));
 for(const response of [new Response('private',{status:404}),ok(null),ok({error:'missing'})])await assert.rejects(verifyPublicCatalog(env,async()=>response));
});
test('catalog workflow is manual, main-only and uses only the management secret; app deployment checks public readiness first',()=>{
 const workflow=parse(readFileSync(new URL('../.github/workflows/catalog-setup.yml',import.meta.url),'utf8'));
 assert.deepEqual(workflow.on.workflow_dispatch.inputs.operation.options,['inspect','apply']);assert.equal(workflow.on.push,undefined);
 assert.equal(workflow.jobs.setup.if,"github.ref == 'refs/heads/main'");assert.deepEqual(workflow.permissions,{contents:'read'});
 const step=workflow.jobs.setup.steps.find(s=>s.env?.SUPABASE_ACCESS_TOKEN);assert.deepEqual(Object.keys(step.env).sort(),['OPERATION','SUPABASE_ACCESS_TOKEN']);
 assert.equal(step.run,'node scripts/catalog-setup.mjs "$OPERATION"');
 const deploy=parse(readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8')).jobs.deploy.steps;
 assert.ok(deploy.findIndex(s=>s.run==='node scripts/catalog-setup.mjs verify-public')<deploy.findIndex(s=>s.run==='npm run deploy'));
});
