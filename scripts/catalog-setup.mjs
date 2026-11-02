import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const projectRef='bagxwxvpzxepsdsrdvoi';
const adminFunctions=[
 'public.save_catalog_product(text,text,text,text,text,text,text,text,text,text,text,boolean)',
 'public.catalog_candidates(text)',
 'public.link_catalog_listings(text,jsonb,text)',
];
const searchFunction='public.search_catalog(text)';
const functions=[...adminFunctions,searchFunction,'public.guard_catalog_metadata()'];
export const inspectSql=`select
 to_regprocedure('public.moderate_listing(uuid,text,text,text,text,text,text,text[],text[])') is not null
 and to_regprocedure('public.is_admin()') is not null
 and coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.products')),false)
 and has_table_privilege('anon','public.products','SELECT') as prerequisites,
 ((select count(*) from information_schema.columns where table_schema='public' and table_name='products' and column_name in ('catalog_code','original_name','variant','source_url'))
 + ${functions.map(fn=>`(to_regprocedure('${fn}') is not null)::int`).join(' + ')}
 + (exists(select 1 from pg_trigger where tgrelid='public.products'::regclass and tgname='products_catalog_metadata' and not tgisinternal))::int
 + (to_regclass('public.products_catalog_code') is not null)::int)::int as object_count,
 ${adminFunctions.map(fn=>`coalesce((select prosecdef from pg_proc where oid=to_regprocedure('${fn}')),false)
 and not coalesce(has_function_privilege('anon',to_regprocedure('${fn}'),'EXECUTE'),true)
 and coalesce(has_function_privilege('authenticated',to_regprocedure('${fn}'),'EXECUTE'),false)`).join(' and ')}
 and coalesce((select not prosecdef from pg_proc where oid=to_regprocedure('${searchFunction}')),false)
 and coalesce(has_function_privilege('anon',to_regprocedure('${searchFunction}'),'EXECUTE'),false)
 and coalesce(has_function_privilege('authenticated',to_regprocedure('${searchFunction}'),'EXECUTE'),false)
 and coalesce((select indisunique from pg_index where indexrelid=to_regclass('public.products_catalog_code')),false)
 and exists(select 1 from pg_trigger where tgrelid='public.products'::regclass and tgname='products_catalog_metadata' and tgfoid=to_regprocedure('public.guard_catalog_metadata()') and tgenabled='O') as secure`;

export function catalogPending(state){
 if(state?.prerequisites!==true)throw Error('Catalog prerequisites missing; inspect existing schema');
 if(state.object_count!==0 && state.object_count!==11)throw Error('Partial catalog schema; inspect before retrying');
 if(state.object_count===11 && state.secure!==true)throw Error('Catalog privileges require inspection');
 return state.object_count===0;
}
export function catalogMigrationSql(){
 const source=readFileSync(new URL('../supabase/049_catalog_workbench.sql',import.meta.url),'utf8');
 if(!/^begin;\s/i.test(source) || !/commit;\s*$/i.test(source))throw Error('Expected transactional catalog migration');
 return `begin; set local lock_timeout='5s'; set local statement_timeout='60s';
 select pg_advisory_xact_lock(74632,49);
 do $guard$ begin
 if (select object_count from (${inspectSql}) s)<>0 then raise exception 'Catalog schema changed; inspect before retrying'; end if;
 end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')}
 notify pgrst, 'reload schema'; commit;`;
}
async function query(token,sql,readOnly,request){
 let response;
 try{response=await request(`https://api.supabase.com/v1/projects/${projectRef}/database/query`,{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
  headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
  body:JSON.stringify({query:sql,read_only:readOnly}),
 });}catch{throw Error('Catalog management request failed; inspect schema before retrying');}
 if(!response.ok)throw Error(`Catalog management request failed (HTTP ${response.status}); inspect schema before retrying`);
 try{return await response.json();}catch{throw Error('Invalid catalog management response; inspect schema before retrying');}
}
export async function setupCatalogDatabase(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode))throw Error('Select inspect or apply');
 if(!env.SUPABASE_ACCESS_TOKEN)throw Error('Missing SUPABASE_ACCESS_TOKEN');
 const state=(await query(env.SUPABASE_ACCESS_TOKEN,inspectSql,true,request))?.[0];
 const pending=catalogPending(state);
 if(mode==='inspect' || !pending)return {pending,applied:false};
 await query(env.SUPABASE_ACCESS_TOKEN,catalogMigrationSql(),false,request);
 if(catalogPending((await query(env.SUPABASE_ACCESS_TOKEN,inspectSql,true,request))?.[0]))throw Error('Catalog schema verification failed');
 return {pending:false,applied:true};
}
export async function verifyPublicCatalog(env,request=fetch){
 const url=env.NEXT_PUBLIC_SUPABASE_URL,key=env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(url!==`https://${projectRef}.supabase.co` || !key)throw Error('Missing or unexpected public Supabase configuration');
 let response;
 try{response=await request(`${url}/rest/v1/rpc/search_catalog`,{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_query:'oshi-catalog-deployment-check'}),
 });}catch{throw Error('Public catalog verification failed (network)');}
 if(!response.ok)throw Error(`Public catalog unavailable (HTTP ${response.status}); apply and verify 049 before deployment`);
 const data=await response.json().catch(()=>null);
 if(!Array.isArray(data))throw Error('Invalid public catalog response');
 return {publicCatalogAccessible:true};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(process.argv[2]==='verify-public'?await verifyPublicCatalog(process.env):await setupCatalogDatabase(process.env,process.argv[2])));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
