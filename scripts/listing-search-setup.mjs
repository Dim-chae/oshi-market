import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery,projectRef} from './supabase-management.mjs';
export const inspectSql=`select
 coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.listings')),false)
 and coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.products')),false)
 and to_regprocedure('public.search_catalog(text)') is not null as prerequisites,
 (select count(*)::int from pg_proc where pronamespace='public'::regnamespace and proname='search_listing_feed') as object_count,
 coalesce((select not prosecdef and provolatile='s' and prorettype='jsonb'::regtype
 from pg_proc where oid=to_regprocedure('public.search_listing_feed(text,text,integer)')),false)
 and coalesce(has_function_privilege('anon',to_regprocedure('public.search_listing_feed(text,text,integer)'),'EXECUTE'),false)
 and coalesce(has_function_privilege('authenticated',to_regprocedure('public.search_listing_feed(text,text,integer)'),'EXECUTE'),false) as secure`;
export function searchPending(state){
 if(state?.prerequisites!==true)throw Error('Search prerequisites missing');
 if(state.object_count!==0 && state.object_count!==1)throw Error('Partial search schema; inspect before retrying');
 if(state.object_count===1 && state.secure!==true)throw Error('Search privileges require inspection');
 return state.object_count===0;
}
export function searchMigrationSql(){
 const source=readFileSync(new URL('../supabase/050_full_listing_search.sql',import.meta.url),'utf8');
 if(!/^begin;\s/i.test(source) || !/commit;\s*$/i.test(source))throw Error('Expected transactional search migration');
 return `begin; set local lock_timeout='5s'; set local statement_timeout='60s';
 select pg_advisory_xact_lock(74632,50);
 do $guard$ begin if (select object_count from (${inspectSql}) s)<>0 then raise exception 'Search schema changed; inspect before retrying'; end if; end $guard$;
 ${source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')}
 notify pgrst,'reload schema'; commit;`;
}
export async function setupSearchDatabase(env,mode,request=fetch){
 if(!['inspect','apply'].includes(mode))throw Error('Select inspect or apply');
 if(!env.SUPABASE_ACCESS_TOKEN)throw Error('Missing SUPABASE_ACCESS_TOKEN');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 const pending=searchPending((await query(inspectSql,true))?.[0]);
 if(mode==='inspect' || !pending)return {pending,applied:false};
 await query(searchMigrationSql(),false);
 if(searchPending((await query(inspectSql,true))?.[0]))throw Error('Search schema verification failed');
 return {pending:false,applied:true};
}
export async function verifyPublicSearch(env,request=fetch){
 const url=env.NEXT_PUBLIC_SUPABASE_URL,key=env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(url!==`https://${projectRef}.supabase.co` || !key)throw Error('Missing or unexpected public Supabase configuration');
 let response;
 try{response=await request(`${url}/rest/v1/rpc/search_listing_feed`,{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_query:'oshi-search-deployment-check',p_order:'newest',p_limit:1}),
 });}catch{throw Error('Public search verification failed (network)');}
 if(!response.ok)throw Error(`Public listing search unavailable (HTTP ${response.status}); apply 050 before deployment`);
 if(!Array.isArray(await response.json().catch(()=>null)))throw Error('Invalid public search response');
 return {publicListingSearchAccessible:true};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(process.argv[2]==='verify-public'?await verifyPublicSearch(process.env):await setupSearchDatabase(process.env,process.argv[2])));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
