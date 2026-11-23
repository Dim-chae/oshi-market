import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {managementQuery} from './supabase-management.mjs';
// 탈퇴 보호 점검(withdrawal-setup) 전에 이미 있는 문자 인증 테이블에 064 정책을 맞춘다.
const tables="to_regclass('public.phone_verifications'),to_regclass('public.phone_challenges'),to_regclass('public.phone_send_limits')";
export const phoneAccessInspectSql=`select
 (select count(*)::int from unnest(array[${tables}]) t where t is not null) as table_count,
 to_regprocedure('public.withdrawal_access_allowed()') is not null as prerequisites,
 (select count(*)::int from pg_policy where polname='withdrawal_access' and polrelid in (${tables})) as policy_count,
 (select count(*)::int from pg_policy where polname='withdrawal_access' and not polpermissive and polrelid in (${tables})) as restrictive_count`;
export function phoneAccessPending(state){
 if(typeof state?.table_count!=='number')throw Error('Phone access state missing');
 if(state.table_count===0)return false;
 if(state.table_count!==3)throw Error('Partial phone schema; inspect before retrying');
 if(state.prerequisites!==true)throw Error('Phone withdrawal prerequisites missing');
 if(state.policy_count===0)return true;
 if(state.policy_count===3&&state.restrictive_count===3)return false;
 throw Error('Phone withdrawal access definition requires inspection');
}
export async function setupPhoneAccess(env,request=fetch){
 if(!env.SUPABASE_ACCESS_TOKEN)throw Error('SUPABASE_ACCESS_TOKEN required for phone access setup');
 const query=(sql,readOnly)=>managementQuery(env.SUPABASE_ACCESS_TOKEN,sql,readOnly,request);
 if(!phoneAccessPending((await query(phoneAccessInspectSql,true))?.[0]))return {applied:false};
 await query(readFileSync(new URL('../supabase/064_phone_withdrawal_access.sql',import.meta.url),'utf8'),false);
 if(phoneAccessPending((await query(phoneAccessInspectSql,true))?.[0]))throw Error('Phone access verification failed');
 return {applied:true};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await setupPhoneAccess(process.env)));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
