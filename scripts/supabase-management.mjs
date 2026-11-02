export const projectRef='bagxwxvpzxepsdsrdvoi';

export async function managementQuery(token,sql,readOnly,request){
 let response;
 try{response=await request(`https://api.supabase.com/v1/projects/${projectRef}/database/query`,{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
  headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
  body:JSON.stringify({query:sql,read_only:readOnly}),
 });}catch{throw Error('Database management request failed; inspect schema before retrying');}
 if(!response.ok)throw Error(`Database management request failed (HTTP ${response.status}); inspect schema before retrying`);
 try{return await response.json();}catch{throw Error('Invalid database management response; inspect schema before retrying');}
}
