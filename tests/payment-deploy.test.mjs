import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paymentDeploymentSecrets,syncPaymentSecrets} from '../scripts/payment-deploy.mjs';
const config={NEXT_PUBLIC_TEST_PAYMENTS_ENABLED:'true',TOSS_CLIENT_KEY:'test_ck_fixture',TOSS_SECRET_KEY:'test_sk_fixture',SUPABASE_SERVICE_ROLE_KEY:'fixture-supabase-server-key',PAYMENTS_RECONCILE_SECRET:'fixture-reconcile-secret-32-characters',TOSS_WEBHOOK_SECURITY_KEY:'12'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-cf-token',CLOUDFLARE_ACCOUNT_ID:'fixture-cf-account'};
test('disabled deployments do not require or mutate payment secrets',()=>{
 assert.equal(paymentDeploymentSecrets({}),null);
 let calls=0;assert.equal(syncPaymentSecrets({},()=>{calls++;}),false);assert.equal(calls,0);
});
test('live, widget, incomplete or malformed secrets fail before deployment activation',()=>{
 for(const patch of [{TOSS_CLIENT_KEY:'live_ck_fixture'},{TOSS_SECRET_KEY:'live_sk_fixture'},{TOSS_CLIENT_KEY:'test_gck_fixture'},{SUPABASE_SERVICE_ROLE_KEY:''},{PAYMENTS_RECONCILE_SECRET:'short'},{TOSS_WEBHOOK_SECURITY_KEY:'wrong'}])assert.throws(()=>paymentDeploymentSecrets({...config,...patch}));
});
test('payment secrets use local Wrangler, fixed existing Worker and stdin without secret values in arguments',()=>{
 let calls=0;assert.equal(syncPaymentSecrets(config,(command,args,options)=>{
  calls++;assert.equal(command,process.execPath);
  assert.deepEqual(args.slice(1),['secret','bulk','--name','oshi-market']);
  assert.ok(args[0].endsWith('/node_modules/wrangler/bin/wrangler.js'));
  assert.ok(!args.join(' ').includes(config.TOSS_SECRET_KEY));
  const input=JSON.parse(options.input);assert.equal(input.PAYMENTS_MODE,'test');assert.equal(input.TOSS_SECRET_KEY,config.TOSS_SECRET_KEY);
  assert.deepEqual(options.stdio,['pipe','pipe','pipe']);
 }),true);assert.equal(calls,1);
});
test('complete test credentials can be staged before the public checkout flag is enabled',()=>{
 const secrets=paymentDeploymentSecrets({...config,NEXT_PUBLIC_TEST_PAYMENTS_ENABLED:'false'});
 assert.equal(secrets.PAYMENTS_MODE,'test');assert.equal(secrets.TOSS_CLIENT_KEY,config.TOSS_CLIENT_KEY);
});
test('CLI rejects misconfigured activation without printing key values',async()=>{
 const {spawnSync}=await import('node:child_process');
 const result=spawnSync(process.execPath,['scripts/payment-deploy.mjs','check'],{cwd:new URL('..',import.meta.url),encoding:'utf8',env:{...process.env,...config,TOSS_SECRET_KEY:'live_sk_MUST_NOT_APPEAR'}});
 assert.equal(result.status,1);assert.ok(!(result.stdout+result.stderr).includes('MUST_NOT_APPEAR'));
});
