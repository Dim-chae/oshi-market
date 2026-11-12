import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phoneDeploymentSecrets, syncPhoneSecrets } from '../scripts/phone-deploy.mjs';
const env = { PHONE_HASH_SECRET: 'a'.repeat(64), SUPABASE_SERVICE_ROLE_KEY: 'b'.repeat(32), CLOUDFLARE_API_TOKEN: 'test', CLOUDFLARE_ACCOUNT_ID: 'account' };
test('phone deployment requires server credentials and never supplies a test hash default', () => {
 for (const key of ['PHONE_HASH_SECRET', 'SUPABASE_SERVICE_ROLE_KEY']) assert.throws(() => phoneDeploymentSecrets({ ...env, [key]: '' }));
 assert.equal(Object.keys(phoneDeploymentSecrets(env)).length, 2);
});
test('phone secrets are piped only to the configured worker without exposing keys in arguments', () => {
 let called = false;
 syncPhoneSecrets(env, (_, args, options) => {
  called = true;
  assert.deepEqual(args.slice(1), ['secret', 'bulk', '--name', 'oshi-market']);
  assert.deepEqual(JSON.parse(options.input), phoneDeploymentSecrets(env));
  assert.ok(!args.join(' ').includes(env.PHONE_HASH_SECRET));
 });
 assert.ok(called);
 assert.throws(() => syncPhoneSecrets({ ...env, CLOUDFLARE_API_TOKEN: '' }));
});
