import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {setTimeout} from 'node:timers/promises';
import {photoContributionInspectSql} from '../../scripts/photo-contribution-setup.mjs';
const container=`oshi-photo-consent-${process.pid}`;
const owner='00000000-0000-0000-0000-000000000003',other='00000000-0000-0000-0000-000000000002';
const first='00000000-0000-0000-0000-000000001000',next='00000000-0000-0000-0000-000000001001';
const sql=input=>execFileSync('docker',['exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1','-At'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe']});
const identity=id=>`reset role;select set_config('request.jwt.claim.sub','${id}',true);set local role authenticated;`;
const tx=input=>sql(`begin;${input} rollback;`);
before(async()=>{
 execFileSync('docker',['run','--rm','-d','--network','none','--name',container,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'],{stdio:'pipe'});
 for(let n=0;n<60;n++){try{sql('select 1');break;}catch(e){if(n===59)throw e;await setTimeout(250);}}
 sql(readFileSync(new URL('./bootstrap.sql',import.meta.url),'utf8'));
 sql(`alter table listings add column seller_id uuid default '00000000-0000-0000-0000-000000000010';update listings set status='active';insert into listings(id,quantity,status) values('${next}',1,'active');
 create table withdrawn(user_id uuid primary key);grant select on withdrawn to authenticated;
 create function withdrawal_access_allowed() returns boolean language sql stable security definer set search_path='' as $$select not exists(select 1 from public.withdrawn where user_id=auth.uid())$$;
 create function guard_withdrawn_write() returns trigger language plpgsql security definer set search_path='' as $$begin if not public.withdrawal_access_allowed() then raise exception 'account withdrawn';end if;if TG_OP='DELETE' then return old;end if;return new;end$$;`);
 sql(readFileSync(new URL('../../supabase/055_photo_contribution.sql',import.meta.url),'utf8'));
});
after(()=>{try{execFileSync('docker',['rm','-f',container],{stdio:'pipe'});}catch{}});
const check=(condition,message)=>`select public.test_assert(${condition},'${message}');`;
test('new accounts have no grant and only the first offered listing receives a prompt',()=>{
 tx(`${identity(owner)}${check("(my_photo_contribution()->'allowed')='null'::jsonb",'initial no consent')}${check(`offer_photo_contribution('${first}')`,'first prompt')}${check(`offer_photo_contribution('${first}')`,'safe repeated request')}${check(`not offer_photo_contribution('${next}')`,'next listing no prompt')}${check("(my_photo_contribution()->'allowed')='null'::jsonb",'offering is not consent')}`);
});
test('participation and refusal persist across later listing offers and changes retain audit history',()=>{
 tx(`${identity(owner)}select offer_photo_contribution('${first}');select set_photo_contribution(true,'${owner}');${check("(my_photo_contribution()->>'allowed')::boolean",'grant saved')}${check(`not offer_photo_contribution('${next}')`,'no repeat after grant')}select set_photo_contribution(false,'${owner}');${check("not (my_photo_contribution()->>'allowed')::boolean",'revocation saved')}${check(`not offer_photo_contribution('${first}')`,'no repeat after refusal')}${check('(select count(*)=2 from photo_contribution_decisions)','history retained')}${check('(select bool_and(policy_version=1) from photo_contribution_decisions)','policy recorded')}`);
});
test('MY choice before a sale suppresses the first prompt',()=>{tx(`${identity(owner)}select set_photo_contribution(false,'${owner}');${check(`not offer_photo_contribution('${first}')`,'no repeated choice')}`);});
test('other users cannot read preferences or decisions or claim another sellers listing',()=>{
 tx(`${identity(owner)}select set_photo_contribution(true,'${owner}');${identity(other)}${check('(select count(*)=0 from photo_contribution_preferences)','private preference')}${check('(select count(*)=0 from photo_contribution_decisions)','private history')}`);
 assert.throws(()=>tx(`${identity(other)}select offer_photo_contribution('${first}');`),/Listing unavailable/);
});
test('direct preference and history writes are denied',()=>{
 for(const query of [`insert into photo_contribution_preferences(user_id,allowed,decided_at) values('${owner}',true,now())`,`update photo_contribution_preferences set allowed=true`,`delete from photo_contribution_preferences`,`insert into photo_contribution_decisions(user_id,allowed,policy_version) values('${owner}',true,1)`])assert.throws(()=>tx(`${identity(owner)}${query};`),/permission denied/);
});
test('anonymous, withdrawn and null decisions cannot grant participation',()=>{
 assert.throws(()=>tx(`set local role anon;select my_photo_contribution();`),/permission denied/);
 assert.throws(()=>tx(`${identity(owner)}select set_photo_contribution(null,'${owner}');`),/Access denied/);
 assert.throws(()=>tx(`${identity(other)}select set_photo_contribution(true,'${owner}');`),/Access denied/);
 for(const query of ['select my_photo_contribution()',`select offer_photo_contribution('${first}')`,`select set_photo_contribution(true,'${owner}')`])assert.throws(()=>tx(`insert into withdrawn values('${owner}');${identity(owner)}${query};`),/Access denied/);
});
test('operational inspection verifies schema and privileges without migration 054',()=>{
 assert.match(sql(photoContributionInspectSql),/t\|5\|t/);
 assert.equal(sql("select to_regclass('public.recent_trades') is null;").trim(),'t');
});
