import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery} from './supabase-management.mjs';
const source=readFileSync(new URL('../supabase/060_cart_order_withdrawal_access.sql',import.meta.url),'utf8');
const expression=column=>`regexp_replace(replace(pg_get_expr(${column},polrelid),'public.',''),'\\s','','g')='(SELECTwithdrawal_access_allowed()ASwithdrawal_access_allowed)'`;
export const cartAccessInspectSql=`select
 to_regclass('public.cart_order_requests') is not null as table_exists,
 to_regprocedure('public.withdrawal_access_allowed()') is not null and to_regprocedure('public.guard_withdrawn_write()') is not null as prerequisites,
 (select count(*)::int from pg_policy where polrelid=to_regclass('public.cart_order_requests') and polname='withdrawal_access') as policy_count,
 (select count(*)::int from pg_trigger where tgrelid=to_regclass('public.cart_order_requests') and tgname='withdrawal_write_guard') as trigger_count,
 exists(select 1 from pg_policy where polrelid=to_regclass('public.cart_order_requests') and polname='withdrawal_access'
 and not polpermissive and polcmd='*' and polroles=array[(select oid from pg_roles where rolname='authenticated')]
 and ${expression('polqual')} and ${expression('polwithcheck')})
 and exists(select 1 from pg_trigger where tgrelid=to_regclass('public.cart_order_requests') and tgname='withdrawal_write_guard'
 and not tgisinternal and tgtype=31 and tgenabled='O' and tgnargs=0 and tgqual is null and tgfoid=to_regprocedure('public.guard_withdrawn_write()'))
 and coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.cart_order_requests')),false)
 and not coalesce(has_table_privilege('authenticated',to_regclass('public.cart_order_requests'),'SELECT,INSERT,UPDATE,DELETE'),true)
 and not coalesce(has_table_privilege('anon',to_regclass('public.cart_order_requests'),'SELECT,INSERT,UPDATE,DELETE'),true) as secure`;
export function cartAccessPending(state){
 if(typeof state?.table_exists!=='boolean')throw Error('Cart access state missing');
 if(!state.table_exists)return false;
 if(state.prerequisites!==true)throw Error('Cart withdrawal prerequisites missing');
 if(state.policy_count===0&&state.trigger_count===0)return true;
 if(state.policy_count===1&&state.trigger_count===1&&state.secure===true)return false;
 throw Error('Cart withdrawal access definition requires inspection');
}
export function cartAccessMigrationSql(){
 if(!/^begin;\s/i.test(source)||!/commit;\s*$/i.test(source))throw Error('Expected transactional migration');
 return `begin;set local lock_timeout='10s';set local statement_timeout='60s';select pg_advisory_xact_lock(74632,60);
 do $guard$ begin if exists(select 1 from pg_policy where polrelid='public.cart_order_requests'::regclass and polname='withdrawal_access')
 or exists(select 1 from pg_trigger where tgrelid='public.cart_order_requests'::regclass and tgname='withdrawal_write_guard')
 then raise exception 'Cart withdrawal schema changed';end if;end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')}
 notify pgrst,'reload schema';commit;`;
}
export async function setupCartAccess(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode)||!env.SUPABASE_ACCESS_TOKEN)throw Error('Cart access setup configuration missing');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 let state=(await query(cartAccessInspectSql,true))?.[0];const pending=cartAccessPending(state);
 if(mode==='inspect')return {pending,applied:false};
 if(pending){await query(cartAccessMigrationSql(),false);state=(await query(cartAccessInspectSql,true))?.[0];}
 if(cartAccessPending(state))throw Error('Cart access verification failed');
 return {pending:false,applied:pending};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await setupCartAccess(process.env,process.argv[2])));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
