import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery} from './supabase-management.mjs';

export const photoContributionInspectSql=`select
 to_regprocedure('public.withdrawal_access_allowed()') is not null and to_regprocedure('public.guard_withdrawn_write()') is not null as prerequisites,
 (to_regclass('public.photo_contribution_preferences') is not null)::int
 +(to_regclass('public.photo_contribution_decisions') is not null)::int
 +(to_regprocedure('public.my_photo_contribution()') is not null)::int
 +(to_regprocedure('public.offer_photo_contribution(uuid)') is not null)::int
 +(to_regprocedure('public.set_photo_contribution(boolean,uuid)') is not null)::int as object_count,
 not exists(select 1 from (values ('photo_contribution_preferences'),('photo_contribution_decisions')) t(name) where
 not coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.'||t.name)),false)
 or coalesce(has_table_privilege('anon',to_regclass('public.'||t.name),'SELECT'),true)
 or coalesce(has_table_privilege('authenticated',to_regclass('public.'||t.name),'INSERT,UPDATE,DELETE'),true)
 or not coalesce(has_table_privilege('authenticated',to_regclass('public.'||t.name),'SELECT'),false)
 or not exists(select 1 from pg_policy where polrelid=to_regclass('public.'||t.name) and polname='withdrawal_access' and not polpermissive)
 or not exists(select 1 from pg_trigger where tgrelid=to_regclass('public.'||t.name) and tgname='withdrawal_write_guard' and tgenabled='O'))
 and not exists(select 1 from (values ('my_photo_contribution()'),('offer_photo_contribution(uuid)'),('set_photo_contribution(boolean,uuid)')) f(name) where
 coalesce(has_function_privilege('anon',to_regprocedure('public.'||f.name),'EXECUTE'),true)
 or not coalesce(has_function_privilege('authenticated',to_regprocedure('public.'||f.name),'EXECUTE'),false)) as secure`;
export function photoContributionPending(state){
 if(state?.prerequisites!==true)throw Error('Photo contribution prerequisites missing');
 if(![0,5].includes(state.object_count))throw Error('Partial photo contribution migration; inspect before retrying');
 if(state.object_count===5 && state.secure!==true)throw Error('Photo contribution permissions require inspection');
 return state.object_count===0;
}
export function photoContributionMigrationSql(){
 const source=readFileSync(new URL('../supabase/055_photo_contribution.sql',import.meta.url),'utf8');
 if(!/^begin;\s/i.test(source)||!/commit;\s*$/i.test(source))throw Error('Expected transactional migration');
 return `begin;set local lock_timeout='10s';set local statement_timeout='60s';select pg_advisory_xact_lock(74632,55);
 do $guard$ begin if to_regclass('public.photo_contribution_preferences') is not null then raise exception 'Photo contribution schema changed'; end if;end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')} commit;`;
}
export async function setupPhotoContribution(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode)||!env.SUPABASE_ACCESS_TOKEN)throw Error('Photo contribution setup configuration missing');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 let state=(await query(photoContributionInspectSql,true))?.[0];
 const pending=photoContributionPending(state);
 if(mode==='inspect')return {pending,applied:false};
 if(pending){await query(photoContributionMigrationSql(),false);state=(await query(photoContributionInspectSql,true))?.[0];}
 if(photoContributionPending(state))throw Error('Photo contribution verification failed');
 return {pending:false,applied:pending};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await setupPhotoContribution(process.env,process.argv[2])));}catch(error){console.error(error.message);process.exitCode=1;}
}
