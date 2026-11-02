import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery} from './supabase-management.mjs';
export const withdrawalInspectSql=`select
 to_regprocedure('public.admin_withdrawals()') is not null and to_regclass('public.payment_refunds') is not null and to_regclass('public.claims') is not null as prerequisites,
 (to_regclass('public.withdrawal_retained_records') is not null)::int + (to_regprocedure('public.withdrawal_operation(uuid,uuid,text)') is not null)::int as object_count,
 coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.withdrawal_retained_records')),false)
 and not coalesce(has_table_privilege('authenticated',to_regclass('public.withdrawal_retained_records'),'SELECT'),true)
 and not coalesce(has_function_privilege('authenticated',to_regprocedure('public.withdrawal_operation(uuid,uuid,text)'),'EXECUTE'),true)
 and coalesce(has_function_privilege('service_role',to_regprocedure('public.withdrawal_operation(uuid,uuid,text)'),'EXECUTE'),false)
 and exists(select 1 from storage.buckets where id='withdrawal-retained' and not public)
 and exists(select 1 from pg_roles,unnest(coalesce(rolconfig,'{}')) setting where rolname='authenticator' and setting='pgrst.db_pre_request=public.check_withdrawal_access')
 and exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='withdrawal_storage_access' and permissive='RESTRICTIVE')
 and not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity
 and not exists(select 1 from pg_policy p where p.polrelid=c.oid and p.polname='withdrawal_access' and not p.polpermissive)) as secure,
 exists(select 1 from pg_trigger where tgrelid=to_regclass('public.withdrawal_requests') and tgname='withdrawal_media_completion_guard'
 and tgfoid=to_regprocedure('public.guard_withdrawal_media_completion()') and tgenabled='O') as media_guard`;
export function withdrawalPending(state){
 if(state?.prerequisites!==true)throw Error('Withdrawal prerequisites missing');
 if(![0,2].includes(state.object_count))throw Error('Partial withdrawal migration; inspect before retrying');
 if(state.object_count===2 && state.secure!==true)throw Error('Withdrawal access protections require inspection');
 return state.object_count===0;
}
export function withdrawalMigrationSql(media=false){
 const source=readFileSync(new URL(media?'../supabase/052_withdrawal_media_completion.sql':'../supabase/051_withdrawal_approval.sql',import.meta.url),'utf8');
 if(!/^begin;\s/i.test(source)||!/commit;\s*$/i.test(source))throw Error('Expected transactional migration');
 return `begin;set local lock_timeout='10s';set local statement_timeout='60s';select pg_advisory_xact_lock(74632,51);
 do $guard$ begin if ${media ? "to_regprocedure('public.guard_withdrawal_media_completion()') is not null" : "to_regclass('public.withdrawal_retained_records') is not null"} then raise exception 'Withdrawal schema changed'; end if;end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')} commit;`;
}
export async function setupWithdrawal(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode)||!env.SUPABASE_ACCESS_TOKEN)throw Error('Withdrawal setup configuration missing');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 let state=(await query(withdrawalInspectSql,true))?.[0];
 const pending=withdrawalPending(state);
 if(mode==='inspect')return {pending,mediaGuard:state.media_guard,applied:false};
 let applied=false;
 if(pending){await query(withdrawalMigrationSql(),false);applied=true;state=(await query(withdrawalInspectSql,true))?.[0];}
 if(withdrawalPending(state))throw Error('Withdrawal verification failed');
 if(state.media_guard!==true){await query(withdrawalMigrationSql(true),false);applied=true;state=(await query(withdrawalInspectSql,true))?.[0];}
 if(withdrawalPending(state)||state.media_guard!==true)throw Error('Withdrawal media verification failed');
 return {pending:false,mediaGuard:true,applied};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await setupWithdrawal(process.env,process.argv[2])));}catch(error){console.error(error.message);process.exitCode=1;}
}
