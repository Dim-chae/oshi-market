import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const projectRef='bagxwxvpzxepsdsrdvoi';
const migrations=['047_test_payment_sessions.sql','048_payment_refunds.sql'];
const objects=[
 ['public.test_payment_sessions','public.begin_test_payment(uuid,jsonb)'],
 ['public.payment_refunds','public.pg_refund_operation(uuid,text,text)'],
];

export const inspectSql=`select
 to_regprocedure('public.confirm_direct_payment(uuid)') is not null as prerequisites,
 ${objects.map(([table,fn],i)=>`to_regclass('${table}') is not null as table_${i}, to_regprocedure('${fn}') is not null as function_${i},
 coalesce((select relrowsecurity from pg_class where oid=to_regclass('${table}')),false)
 and not has_table_privilege('authenticated',to_regclass('${table}'),'SELECT')
 and not has_table_privilege('anon',to_regclass('${table}'),'SELECT')
 and has_table_privilege('service_role',to_regclass('${table}'),'SELECT')
 and has_function_privilege('${i===0?'authenticated':'service_role'}',to_regprocedure('${fn}'),'EXECUTE')
 and not has_function_privilege('anon',to_regprocedure('${fn}'),'EXECUTE')
 ${i===1?`and not has_function_privilege('authenticated',to_regprocedure('${fn}'),'EXECUTE')`:''} as secure_${i}`).join(',\n')};`;

export function pendingMigrations(state) {
 if(state?.prerequisites!==true)throw Error('Required direct-payment migration is missing');
 const pending=[];
 for(let i=0;i<migrations.length;i++){
  if(typeof state[`table_${i}`]!=='boolean' || typeof state[`function_${i}`]!=='boolean' || state[`table_${i}`]!==state[`function_${i}`])throw Error('Incomplete payment schema; inspect database before retrying');
  if(state[`table_${i}`] && state[`secure_${i}`]!==true)throw Error('Payment database privileges require inspection');
  if(!state[`table_${i}`])pending.push(migrations[i]);
 }
 if(pending.includes(migrations[0]) && !pending.includes(migrations[1]))throw Error('Payment migration order is inconsistent');
 return pending;
}

export function migrationSql(pending,read=path=>readFileSync(new URL(`../supabase/${path}`,import.meta.url),'utf8')) {
 if(!pending.length || pending.some(name=>!migrations.includes(name)) || new Set(pending).size!==pending.length)throw Error('Invalid migration selection');
 if(pending.length===2 && pending[0]!==migrations[0])throw Error('Invalid migration order');
 const guards=pending.map(name=>{
  const index=migrations.indexOf(name);
  return `if to_regclass('${objects[index][0]}') is not null or to_regprocedure('${objects[index][1]}') is not null then raise exception 'Payment schema changed; inspect before retrying'; end if;`;
 }).join('\n');
 const bodies=pending.map(name=>{
  const source=read(name);
  if(!/^begin;\s/i.test(source) || !/commit;\s*$/i.test(source))throw Error('Expected transactional migration');
  return source.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'');
 }).join('\n');
 return `begin; set local lock_timeout='5s'; set local statement_timeout='60s';
 select pg_advisory_xact_lock(74632,47);
 do $$ begin ${guards} end $$;
 ${bodies}
 notify pgrst, 'reload schema';
 commit;`;
}

async function query(token,sql,readOnly,request) {
 let response;
 try {
  response=await request(`https://api.supabase.com/v1/projects/${projectRef}/database/query`,{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
   headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
   body:JSON.stringify({query:sql,read_only:readOnly}),
  });
 }catch{throw Error('Supabase management request failed; inspect schema before retrying');}
 if(!response.ok)throw Error(`Supabase management request failed (HTTP ${response.status}); inspect schema before retrying`);
 try{return await response.json();}catch{throw Error('Invalid Supabase management response; inspect schema before retrying');}
}

export async function setupPaymentDatabase(env,mode,request=fetch) {
 if(!['inspect','apply'].includes(mode))throw Error('Select inspect or apply');
 if(!env.SUPABASE_ACCESS_TOKEN)throw Error('Missing SUPABASE_ACCESS_TOKEN');
 const rows=await query(env.SUPABASE_ACCESS_TOKEN,inspectSql,true,request);
 const pending=pendingMigrations(rows?.[0]);
 if(mode==='inspect' || !pending.length)return {pending,applied:[]};
 await query(env.SUPABASE_ACCESS_TOKEN,migrationSql(pending),false,request);
 const final=await query(env.SUPABASE_ACCESS_TOKEN,inspectSql,true,request);
 if(pendingMigrations(final?.[0]).length)throw Error('Payment schema verification failed');
 return {pending:[],applied:pending};
}

export async function checkPaymentCredentials(env,request=fetch) {
 if(!/^test_ck_[A-Za-z0-9_-]+$/.test(env.TOSS_CLIENT_KEY??'') || !/^test_sk_[A-Za-z0-9_-]+$/.test(env.TOSS_SECRET_KEY??''))throw Error('API individual integration test keys required');
 if(!env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Missing Supabase server key');
 let response;
 let tossError;
 try{
  response=await request('https://api.tosspayments.com/v1/payments/orders/oshi-credential-check-no-payment',{
   redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{Authorization:`Basic ${Buffer.from(`${env.TOSS_SECRET_KEY}:`).toString('base64')}`},
  });
 }catch{tossError='Toss test credential check failed (network)';}
 if(response){
  const payload=await response.json().catch(()=>null);
  if(response.status!==404 || payload?.code!=='NOT_FOUND_PAYMENT'){
   const publicCode=typeof payload?.code==='string' && /^[A-Z][A-Z0-9_]{2,59}$/.test(payload.code)?payload.code:'unrecognized_response';
   let code=`; ${publicCode}`;
   if(response.status===403 && publicCode==='unrecognized_response'){
    try{
     const baseline=await request('https://api.tosspayments.com/v1/payments/orders/oshi-credential-check-no-payment',{
      redirect:'error',signal:AbortSignal.timeout(15000),
     });
     code+=`; unauthenticated probe HTTP ${baseline.status}`;
    }catch{code+='; unauthenticated probe network failure';}
   }
   tossError=`Toss test credential check failed (HTTP ${response.status}${code})`;
  }
 }
 const key=env.SUPABASE_SERVICE_ROLE_KEY;
 const headers={apikey:key};
 if(!key.startsWith('sb_secret_'))headers.Authorization=`Bearer ${key}`;
 try{
  response=await request(`https://${projectRef}.supabase.co/rest/v1/payment_refunds?select=id&limit=0`,{
   headers,redirect:'error',signal:AbortSignal.timeout(15000),
  });
 }catch{throw Error('Supabase server key check failed');}
 if(!response.ok)throw Error(`Supabase server key check failed (HTTP ${response.status})`);
 if(tossError)throw Error(`${tossError}; Supabase private table access passed`);
 return {tossSecretAuthenticated:true,supabasePrivateTableAccessible:true};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
  const mode=process.argv[2];
  const result=mode==='credentials'?await checkPaymentCredentials(process.env):await setupPaymentDatabase(process.env,mode);
  console.log(JSON.stringify(result));
 }catch(error){
  console.error(error.message);
  process.exitCode=1;
 }
}
