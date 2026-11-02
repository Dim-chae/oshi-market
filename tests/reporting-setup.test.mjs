import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reportingPending,reportingMigrationSql,setupReporting} from '../scripts/reporting-setup.mjs';

test('reporting activation fails closed for partial schema, missing prerequisites or unsafe permissions',()=>{
 assert.equal(reportingPending({prerequisites:true,object_count:0,secure:false}),true);
 assert.equal(reportingPending({prerequisites:true,object_count:3,secure:true}),false);
 for(const state of [null,{prerequisites:false},{prerequisites:true,object_count:1},{prerequisites:true,object_count:3,secure:false}]) assert.throws(()=>reportingPending(state));
 const sql=reportingMigrationSql();
 assert.match(sql,/pg_advisory_xact_lock\(74632,53\)/);assert.match(sql,/statement_timeout/);assert.match(sql,/Reporting schema changed/);
});
test('reporting activation applies only once and verifies permissions afterward',async()=>{
 const calls=[];
 const request=async (_url,options)=>{
  const body=JSON.parse(options.body);calls.push(body);
  return Response.json(calls.length===1?[{prerequisites:true,object_count:0,secure:false}]:calls.length===2?[]:[{prerequisites:true,object_count:3,secure:true}]);
 };
 assert.deepEqual(await setupReporting({SUPABASE_ACCESS_TOKEN:'dummy'},'apply',request),{pending:false,applied:true});
 assert.deepEqual(calls.map(c=>c.read_only),[true,false,true]);
 let count=0;
 assert.deepEqual(await setupReporting({SUPABASE_ACCESS_TOKEN:'dummy'},'apply',async()=>{count++;return Response.json([{prerequisites:true,object_count:3,secure:true}]);}),{pending:false,applied:false});
 assert.equal(count,1);
});
