import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery} from './supabase-management.mjs';
const source=readFileSync(new URL('../supabase/057_atomic_cart_orders.sql',import.meta.url),'utf8');
const body=source.match(/as \$\$([\s\S]*?)\$\$;/)?.[1];
if(!body)throw Error('Cart order migration body missing');
export const cartOrderInspectSql=`select
 to_regprocedure('public.place_order(uuid,uuid[],text,text,text,text,text,text,text)') is not null as prerequisites,
 to_regclass('public.cart_order_requests') is not null as table_exists,
 to_regprocedure('public.place_cart_order(uuid,jsonb,text)') is not null as function_exists,
 coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.cart_order_requests')),false)
 and not coalesce(has_table_privilege('anon',to_regclass('public.cart_order_requests'),'SELECT,INSERT,UPDATE,DELETE'),true)
 and not coalesce(has_table_privilege('authenticated',to_regclass('public.cart_order_requests'),'SELECT,INSERT,UPDATE,DELETE'),true)
 and coalesce(has_function_privilege('authenticated',to_regprocedure('public.place_cart_order(uuid,jsonb,text)'),'EXECUTE'),false)
 and not coalesce(has_function_privilege('anon',to_regprocedure('public.place_cart_order(uuid,jsonb,text)'),'EXECUTE'),true)
 and coalesce((select prosecdef and proconfig @> array['search_path=""'] and md5(prosrc)=md5($expected$${body}$expected$)
 from pg_proc where oid=to_regprocedure('public.place_cart_order(uuid,jsonb,text)')),false)
 and (select count(*)=4 from information_schema.columns where table_schema='public' and table_name='cart_order_requests'
 and (column_name,data_type,is_nullable) in (('buyer_id','uuid','NO'),('request_id','uuid','NO'),('request_hash','text','NO'),('order_ids','ARRAY','NO')))
 and exists(select 1 from pg_constraint where conrelid=to_regclass('public.cart_order_requests') and contype='p'
 and pg_get_constraintdef(oid)='PRIMARY KEY (buyer_id, request_id)') as secure`;
export function cartOrderPending(state){
 if(state?.prerequisites!==true||typeof state.table_exists!=='boolean'||typeof state.function_exists!=='boolean')throw Error('Cart order prerequisites require inspection');
 if(state.table_exists!==state.function_exists)throw Error('Partial cart order migration; inspect before retrying');
 if(state.table_exists&&state.secure!==true)throw Error('Cart order definition or permissions require inspection');
 return !state.table_exists;
}
export function cartOrderMigrationSql(){
 if(!/^begin;\s/i.test(source)||!/commit;\s*$/i.test(source))throw Error('Expected transactional migration');
 return `begin;set local lock_timeout='10s';set local statement_timeout='60s';select pg_advisory_xact_lock(74632,57);
 do $guard$ begin if to_regclass('public.cart_order_requests') is not null or to_regprocedure('public.place_cart_order(uuid,jsonb,text)') is not null
 then raise exception 'Cart order schema changed';end if;end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')}
 notify pgrst,'reload schema';commit;`;
}
export async function setupCartOrders(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode)||!env.SUPABASE_ACCESS_TOKEN)throw Error('Cart order setup configuration missing');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 let state=(await query(cartOrderInspectSql,true))?.[0];const pending=cartOrderPending(state);
 if(mode==='inspect')return {pending,applied:false};
 if(pending){await query(cartOrderMigrationSql(),false);state=(await query(cartOrderInspectSql,true))?.[0];}
 if(cartOrderPending(state))throw Error('Cart order verification failed');
 return {pending:false,applied:pending};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await setupCartOrders(process.env,process.argv[2])));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
