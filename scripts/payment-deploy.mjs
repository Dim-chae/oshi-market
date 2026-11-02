import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export function paymentDeploymentSecrets(env) {
 const names=['TOSS_CLIENT_KEY','TOSS_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY','PAYMENTS_RECONCILE_SECRET','TOSS_WEBHOOK_SECURITY_KEY'];
 if(env.NEXT_PUBLIC_TEST_PAYMENTS_ENABLED!=='true' && !names.every(name=>env[name]))return null;
 const validations={
  TOSS_CLIENT_KEY:value=>/^test_ck_[A-Za-z0-9_-]+$/.test(value ?? ''),
  TOSS_SECRET_KEY:value=>/^test_sk_[A-Za-z0-9_-]+$/.test(value ?? ''),
  SUPABASE_SERVICE_ROLE_KEY:value=>typeof value==='string' && value.length>=16 && !/\s/.test(value),
  PAYMENTS_RECONCILE_SECRET:value=>typeof value==='string' && value.length>=32 && !/[\r\n]/.test(value),
  TOSS_WEBHOOK_SECURITY_KEY:value=>/^[a-fA-F0-9]{64}$/.test(value ?? ''),
 };
 const secrets={PAYMENTS_MODE:'test'};
 for(const [name,validate] of Object.entries(validations)){
  if(!validate(env[name]))throw Error(`Missing or invalid ${name}`);
  secrets[name]=env[name];
 }
 return secrets;
}
export function syncPaymentSecrets(env,run=execFileSync) {
 const secrets=paymentDeploymentSecrets(env);
 if(!secrets)return false;
 if(!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID)throw Error('Cloudflare deployment credentials required');
 const cli=fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js',import.meta.url));
 run(process.execPath,[cli,'secret','bulk','--name','oshi-market'],{input:JSON.stringify(secrets),encoding:'utf8',stdio:['pipe','pipe','pipe'],env});
 return true;
}
if(process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1]){
 try {
  if(process.argv[2]==='check')paymentDeploymentSecrets(process.env);
  else if(process.argv[2]==='sync')syncPaymentSecrets(process.env);
  else throw Error('Invalid payment deployment operation');
 }catch{
  console.error('Payment deployment configuration or secret synchronization failed. Check private deployment settings.');
  process.exitCode=1;
 }
}
