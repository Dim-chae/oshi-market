import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery} from './supabase-management.mjs';

const source=readFileSync(new URL('../supabase/058_direct_checkout_only.sql',import.meta.url),'utf8');
const body=source.match(/as \$\$([\s\S]*?)\$\$;/)?.[1];
if(!body)throw Error('Direct checkout migration body missing');
export const directCheckoutInspectSql=`select
 to_regclass('public.orders') is not null and to_regclass('public.test_payment_sessions') is not null
 and to_regprocedure('public.place_cart_order(uuid,jsonb,text)') is not null as prerequisites,
 to_regprocedure('public.guard_direct_checkout_only()') is not null as function_exists,
 (select count(*)::integer from pg_trigger where not tgisinternal and tgname='direct_checkout_only'
 and tgrelid in (to_regclass('public.orders'),to_regclass('public.test_payment_sessions'))) as trigger_count,
 coalesce((select prosecdef and proconfig @> array['search_path=""'] and md5(prosrc)=md5($expected$${body}$expected$)
 from pg_proc where oid=to_regprocedure('public.guard_direct_checkout_only()')),false)
 and not coalesce(has_function_privilege('anon',to_regprocedure('public.guard_direct_checkout_only()'),'EXECUTE'),true)
 and not coalesce(has_function_privilege('authenticated',to_regprocedure('public.guard_direct_checkout_only()'),'EXECUTE'),true)
 and (select count(*)=2 from pg_trigger where not tgisinternal and tgname='direct_checkout_only' and tgtype=7 and tgenabled='O'
 and tgfoid=to_regprocedure('public.guard_direct_checkout_only()')
 and tgqual is null and tgnargs=0
 and tgrelid in (to_regclass('public.orders'),to_regclass('public.test_payment_sessions'))) as secure`;

export function directCheckoutPending(state){
 if(state?.prerequisites!==true||typeof state.function_exists!=='boolean'||!Number.isInteger(state.trigger_count))throw Error('Direct checkout prerequisites require inspection');
 if(!state.function_exists&&state.trigger_count===0)return true;
 if(state.function_exists&&state.trigger_count===2&&state.secure===true)return false;
 throw Error('Direct checkout definition or permissions require inspection');
}
export function directCheckoutMigrationSql(){
 if(!/^begin;\s/i.test(source)||!/commit;\s*$/i.test(source))throw Error('Expected transactional migration');
 return `begin;set local lock_timeout='10s';set local statement_timeout='60s';select pg_advisory_xact_lock(74632,58);
 do $guard$ begin if to_regprocedure('public.guard_direct_checkout_only()') is not null
 or exists(select 1 from pg_trigger where tgname='direct_checkout_only' and tgrelid in ('public.orders'::regclass,'public.test_payment_sessions'::regclass))
 then raise exception 'Direct checkout schema changed';end if;end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')}
 notify pgrst,'reload schema';commit;`;
}
export async function setupDirectCheckout(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode)||!env.SUPABASE_ACCESS_TOKEN)throw Error('Direct checkout setup configuration missing');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 let state=(await query(directCheckoutInspectSql,true))?.[0];const pending=directCheckoutPending(state);
 if(mode==='inspect')return {pending,applied:false};
 if(pending){await query(directCheckoutMigrationSql(),false);state=(await query(directCheckoutInspectSql,true))?.[0];}
 if(directCheckoutPending(state))throw Error('Direct checkout verification failed');
 return {pending:false,applied:pending};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await setupDirectCheckout(process.env,process.argv[2])));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
