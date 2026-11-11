import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery} from './supabase-management.mjs';

const source=readFileSync(new URL('../supabase/059_direct_claim_refund_receipt.sql',import.meta.url),'utf8');
const previous=readFileSync(new URL('../supabase/048_payment_refunds.sql',import.meta.url),'utf8');
const signatures=['answer_refund(uuid,boolean)','confirm_return(uuid)','report_direct_claim_refund(uuid)','confirm_direct_claim_refund(uuid)'];
function checks(sql,items){
 return items.map(signature=>{
  const name=signature.split('(')[0];
  const body=sql.match(new RegExp(`function public\\.${name}\\([^]*?as \\$\\$([^]*?)\\$\\$;`))?.[1];
  if(!body)throw Error('Missing claim function body');
  return `coalesce((select prosecdef and proconfig @> array['search_path=""'] and md5(prosrc)=md5($expected$${body}$expected$)
   from pg_proc where oid=to_regprocedure('public.${signature}')),false)
   and coalesce(has_function_privilege('authenticated',to_regprocedure('public.${signature}'),'EXECUTE'),false)
   and not coalesce(has_function_privilege('anon',to_regprocedure('public.${signature}'),'EXECUTE'),true)`;
 }).join(' and ');
}
export const claimRefundInspectSql=`select
 to_regprocedure('public.guard_direct_checkout_only()') is not null
 and to_regprocedure('public.answer_refund_simulation(uuid,boolean)') is not null
 and to_regprocedure('public.confirm_return_simulation(uuid)') is not null as prerequisites,
 (select count(*)::int from information_schema.columns where table_schema='public' and table_name='claims'
 and column_name in ('direct_refund_kind','refund_reported_at','refund_received_at')) as column_count,
 (select count(*)::int from pg_proc where oid in (to_regprocedure('public.report_direct_claim_refund(uuid)'),to_regprocedure('public.confirm_direct_claim_refund(uuid)'))) as function_count,
 (${checks(previous,signatures.slice(0,2))}) as previous_ready,
 (${checks(source,signatures)})
 and (select count(*)=3 from information_schema.columns where table_schema='public' and table_name='claims'
 and (column_name,data_type,is_nullable) in (('direct_refund_kind','text','YES'),('refund_reported_at','timestamp with time zone','YES'),('refund_received_at','timestamp with time zone','YES')))
 and exists(select 1 from pg_constraint where conrelid=to_regclass('public.claims') and conname='claims_status_check'
 and convalidated and pg_get_constraintdef(oid)=$check$CHECK ((status = ANY (ARRAY['open'::text, 'refund_offered'::text, 'return_requested'::text, 'returning'::text, 'disputed'::text, 'resolved'::text, 'withdrawn'::text, 'refund_pending'::text, 'refund_reported'::text])))$check$)
 as secure`;
export function claimRefundPending(state){
 if(state?.prerequisites!==true)throw Error('Claim refund prerequisites require inspection');
 if(state.column_count===0&&state.function_count===0&&state.previous_ready===true)return true;
 if(state.column_count===3&&state.function_count===2&&state.secure===true)return false;
 throw Error('Claim refund definition or permissions require inspection');
}
export function claimRefundMigrationSql(){
 if(!/^begin;\s/i.test(source)||!/commit;\s*$/i.test(source))throw Error('Expected transactional migration');
 return `begin;set local lock_timeout='10s';set local statement_timeout='60s';select pg_advisory_xact_lock(74632,59);
 do $guard$ begin if exists(select 1 from information_schema.columns where table_schema='public' and table_name='claims' and column_name in ('direct_refund_kind','refund_reported_at','refund_received_at'))
 or to_regprocedure('public.report_direct_claim_refund(uuid)') is not null or to_regprocedure('public.confirm_direct_claim_refund(uuid)') is not null
 then raise exception 'Claim refund schema changed';end if;end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')}
 notify pgrst,'reload schema';commit;`;
}
export async function setupClaimRefund(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode)||!env.SUPABASE_ACCESS_TOKEN)throw Error('Claim refund setup configuration missing');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 let state=(await query(claimRefundInspectSql,true))?.[0];const pending=claimRefundPending(state);
 if(mode==='inspect')return {pending,applied:false};
 if(pending){await query(claimRefundMigrationSql(),false);state=(await query(claimRefundInspectSql,true))?.[0];}
 if(claimRefundPending(state))throw Error('Claim refund verification failed');
 return {pending:false,applied:pending};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await setupClaimRefund(process.env,process.argv[2])));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
