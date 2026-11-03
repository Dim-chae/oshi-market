import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery} from './supabase-management.mjs';

export const recentTradesInspectSql=`select
 to_regclass('public.products') is not null and to_regclass('public.claims') is not null
 and exists(select 1 from pg_attribute where attrelid=to_regclass('public.orders') and attname='test_payment_session_id' and not attisdropped) as prerequisites,
 (select count(*)::int from pg_attribute where not attisdropped and
   ((attrelid=to_regclass('public.orders') and attname='is_test') or
    (attrelid=to_regclass('public.order_items') and attname='product_id_at_order')))
 + (to_regprocedure('public.guard_order_test_mode()') is not null)::int
 + (to_regprocedure('public.snapshot_order_product()') is not null)::int
 + (to_regprocedure('public.product_recent_trades(text[])') is not null)::int
 + (select count(*)::int from pg_trigger where not tgisinternal and
   ((tgrelid=to_regclass('public.orders') and tgname='guard_order_test_mode') or
    (tgrelid=to_regclass('public.order_items') and tgname='snapshot_order_product')))
 + (to_regclass('public.order_items_product_trade') is not null)::int as object_count,
 coalesce(has_function_privilege('anon',to_regprocedure('public.product_recent_trades(text[])'),'EXECUTE'),false)
 and coalesce(has_function_privilege('authenticated',to_regprocedure('public.product_recent_trades(text[])'),'EXECUTE'),false)
 and not coalesce(has_function_privilege('authenticated',to_regprocedure('public.guard_order_test_mode()'),'EXECUTE'),true)
 and not coalesce(has_function_privilege('authenticated',to_regprocedure('public.snapshot_order_product()'),'EXECUTE'),true)
 and exists(select 1 from pg_proc where oid=to_regprocedure('public.product_recent_trades(text[])') and prosecdef and proconfig @> array['search_path=""'])
 and (select count(*)=2 from pg_trigger where tgenabled='O' and
   ((tgrelid=to_regclass('public.orders') and tgname='guard_order_test_mode') or
    (tgrelid=to_regclass('public.order_items') and tgname='snapshot_order_product'))) as secure`;
export function recentTradesPending(state){
 if(state?.prerequisites!==true)throw Error('Recent trades prerequisites missing');
 if(![0,8].includes(state.object_count))throw Error('Partial recent trades migration; inspect before retrying');
 if(state.object_count===8 && state.secure!==true)throw Error('Recent trades permissions require inspection');
 return state.object_count===0;
}
export function recentTradesMigrationSql(){
 const source=readFileSync(new URL('../supabase/054_product_recent_trades.sql',import.meta.url),'utf8');
 if(!/^begin;\s/i.test(source)||!/commit;\s*$/i.test(source))throw Error('Expected transactional migration');
 return `begin;set local lock_timeout='10s';set local statement_timeout='60s';select pg_advisory_xact_lock(74632,54);
 do $guard$ begin if to_regprocedure('public.product_recent_trades(text[])') is not null then raise exception 'Recent trades schema changed'; end if;end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')} commit;`;
}
export async function setupRecentTrades(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode)||!env.SUPABASE_ACCESS_TOKEN)throw Error('Recent trades setup configuration missing');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 let state=(await query(recentTradesInspectSql,true))?.[0];
 const pending=recentTradesPending(state);
 if(mode==='inspect')return {pending,applied:false};
 if(pending){await query(recentTradesMigrationSql(),false);state=(await query(recentTradesInspectSql,true))?.[0];}
 if(recentTradesPending(state))throw Error('Recent trades verification failed');
 return {pending:false,applied:pending};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await setupRecentTrades(process.env,process.argv[2])));}catch(error){console.error(error.message);process.exitCode=1;}
}
