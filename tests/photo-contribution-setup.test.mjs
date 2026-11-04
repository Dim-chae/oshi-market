import {test} from 'node:test';
import assert from 'node:assert/strict';
import {photoContributionPending,photoContributionMigrationSql,setupPhotoContribution} from '../scripts/photo-contribution-setup.mjs';

test('photoContribution activation fails closed for partial schema, missing prerequisites or unsafe permissions',()=>{
 assert.equal(photoContributionPending({prerequisites:true,object_count:0,secure:false}),true);
 assert.equal(photoContributionPending({prerequisites:true,object_count:5,secure:true}),false);
 for(const state of [null,{prerequisites:false},{prerequisites:true,object_count:1},{prerequisites:true,object_count:5,secure:false}]) assert.throws(()=>photoContributionPending(state));
 const sql=photoContributionMigrationSql();
 assert.match(sql,/pg_advisory_xact_lock\(74632,55\)/);assert.match(sql,/statement_timeout/);assert.match(sql,/Photo contribution schema changed/);
});
test('photoContribution activation applies only once and verifies permissions afterward',async()=>{
 const calls=[];
 const request=async (_url,options)=>{
  const body=JSON.parse(options.body);calls.push(body);
  return Response.json(calls.length===1?[{prerequisites:true,object_count:0,secure:false}]:calls.length===2?[]:[{prerequisites:true,object_count:5,secure:true}]);
 };
 assert.deepEqual(await setupPhotoContribution({SUPABASE_ACCESS_TOKEN:'dummy'},'apply',request),{pending:false,applied:true});
 assert.deepEqual(calls.map(c=>c.read_only),[true,false,true]);
 let count=0;
 assert.deepEqual(await setupPhotoContribution({SUPABASE_ACCESS_TOKEN:'dummy'},'apply',async()=>{count++;return Response.json([{prerequisites:true,object_count:5,secure:true}]);}),{pending:false,applied:false});
 assert.equal(count,1);
});
