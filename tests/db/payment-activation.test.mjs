import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {setTimeout} from 'node:timers/promises';
import {inspectSql,pendingMigrations,migrationSql} from '../../scripts/payment-setup.mjs';

const container=`oshi-pg-activation-${process.pid}`;
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const sql=input=>execFileSync('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
const state=()=>JSON.parse(sql(`select row_to_json(s) from (${inspectSql.replace(/;$/,'')}) s;`).trim());

before(async()=>{
 execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(error){if(n===59)throw error;await setTimeout(250);}}
 sql(file('./bootstrap.sql'));sql(file('./direct-payment-fixture.sql'));
 sql(file('../../supabase/021_quantity.sql'));
 sql("alter table orders add constraint orders_status_check check(status in ('paid','accepted','shipped','completed','claimed','returned','cancelled','expired','declined'));");
 sql(file('../../supabase/024_claims.sql'));sql(file('../../supabase/025_claim_note_dedupe.sql'));
 sql(file('../../supabase/041_order_shipping_validation.sql'));sql(file('../../supabase/043_direct_payment_stages.sql'));
 sql('create role service_role bypassrls;');
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});

test('guarded payment migration rolls back as a unit, applies once and preserves private permissions',()=>{
 const pending=pendingMigrations(state());assert.equal(pending.length,2);
 const bad=migrationSql(pending).replace('notify pgrst,',"select missing_function_to_force_rollback(); notify pgrst,");
 assert.throws(()=>sql(bad));assert.deepEqual(pendingMigrations(state()),pending);
 const apply=migrationSql(pending);sql(apply);
 assert.deepEqual(pendingMigrations(state()),[]);
 assert.throws(()=>sql(apply));
 assert.deepEqual(pendingMigrations(state()),[]);
 assert.equal(sql("select has_function_privilege('authenticated','public.begin_test_payment(uuid,jsonb)','execute') and not has_function_privilege('authenticated','public.pg_refund_operation(uuid,text,text)','execute') and has_function_privilege('service_role','public.pg_refund_operation(uuid,text,text)','execute') and not has_table_privilege('authenticated','public.payment_refunds','select');").trim(),'t');
 assert.equal(sql("select to_regclass('public.trade_verifications') is null;").trim(),'t');
});
