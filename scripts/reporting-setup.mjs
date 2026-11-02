import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery} from './supabase-management.mjs';

export const reportingInspectSql=`select
 to_regprocedure('public.moderate_listing(uuid,text,text,text,text,text,text,text[],text[])') is not null
 and to_regprocedure('public.guard_withdrawn_write()') is not null as prerequisites,
 (to_regclass('public.listing_reports') is not null)::int
 +(to_regprocedure('public.report_listing(uuid,text,text)') is not null)::int
 +(to_regprocedure('public.review_listing_report(uuid,text,text)') is not null)::int as object_count,
 coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.listing_reports')),false)
 and not coalesce(has_table_privilege('anon',to_regclass('public.listing_reports'),'SELECT'),true)
 and coalesce(has_table_privilege('authenticated',to_regclass('public.listing_reports'),'SELECT'),false)
 and not coalesce(has_table_privilege('authenticated',to_regclass('public.listing_reports'),'INSERT,UPDATE,DELETE'),true)
 and not coalesce(has_function_privilege('anon',to_regprocedure('public.report_listing(uuid,text,text)'),'EXECUTE'),true)
 and not coalesce(has_function_privilege('anon',to_regprocedure('public.review_listing_report(uuid,text,text)'),'EXECUTE'),true)
 and coalesce(has_function_privilege('authenticated',to_regprocedure('public.report_listing(uuid,text,text)'),'EXECUTE'),false)
 and coalesce(has_function_privilege('authenticated',to_regprocedure('public.review_listing_report(uuid,text,text)'),'EXECUTE'),false)
 and exists(select 1 from pg_policy where polrelid=to_regclass('public.listing_reports') and polname='withdrawal_access' and not polpermissive)
 and exists(select 1 from pg_trigger where tgrelid=to_regclass('public.listing_reports') and tgname='withdrawal_write_guard' and tgenabled='O') as secure`;
export function reportingPending(state){
 if(state?.prerequisites!==true)throw Error('Reporting prerequisites missing');
 if(![0,3].includes(state.object_count))throw Error('Partial reporting migration; inspect before retrying');
 if(state.object_count===3 && state.secure!==true)throw Error('Reporting permissions require inspection');
 return state.object_count===0;
}
export function reportingMigrationSql(){
 const source=readFileSync(new URL('../supabase/053_listing_reports.sql',import.meta.url),'utf8');
 if(!/^begin;\s/i.test(source)||!/commit;\s*$/i.test(source))throw Error('Expected transactional migration');
 return `begin;set local lock_timeout='10s';set local statement_timeout='60s';select pg_advisory_xact_lock(74632,53);
 do $guard$ begin if to_regclass('public.listing_reports') is not null then raise exception 'Reporting schema changed'; end if;end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')} commit;`;
}
export async function setupReporting(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode)||!env.SUPABASE_ACCESS_TOKEN)throw Error('Reporting setup configuration missing');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 let state=(await query(reportingInspectSql,true))?.[0];
 const pending=reportingPending(state);
 if(mode==='inspect')return {pending,applied:false};
 if(pending){await query(reportingMigrationSql(),false);state=(await query(reportingInspectSql,true))?.[0];}
 if(reportingPending(state))throw Error('Reporting verification failed');
 return {pending:false,applied:pending};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await setupReporting(process.env,process.argv[2])));}catch(error){console.error(error.message);process.exitCode=1;}
}
