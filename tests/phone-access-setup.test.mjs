import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phoneAccessPending, setupPhoneAccess } from '../scripts/phone-access-setup.mjs';
const env = { SUPABASE_ACCESS_TOKEN: 'test-token' };
const state = (table_count, policy_count, restrictive_count = policy_count) => ({ table_count, prerequisites: true, policy_count, restrictive_count });
test('phone access is pending only when existing phone tables lack the policy', () => {
 assert.equal(phoneAccessPending(state(0, 0)), false);
 assert.equal(phoneAccessPending(state(3, 0)), true);
 assert.equal(phoneAccessPending(state(3, 3)), false);
 assert.throws(() => phoneAccessPending(state(2, 0)), /Partial phone schema/);
 assert.throws(() => phoneAccessPending(state(3, 1)), /requires inspection/);
 assert.throws(() => phoneAccessPending(state(3, 3, 2)), /requires inspection/);
 assert.throws(() => phoneAccessPending({ ...state(3, 0), prerequisites: false }), /prerequisites/);
});
test('phone access setup applies 064 once and rechecks', async () => {
 const responses = [[state(3, 0)], [], [state(3, 3)]], sql = [];
 const result = await setupPhoneAccess(env, async (_, options) => { sql.push(JSON.parse(options.body)); return Response.json(responses.shift()); });
 assert.deepEqual(result, { applied: true });
 assert.equal(sql[0].read_only, true);
 assert.match(sql[1].query, /policy withdrawal_access on public.phone_verifications/);
 assert.equal(responses.length, 0);
 assert.deepEqual(await setupPhoneAccess(env, async () => Response.json([state(3, 3)])), { applied: false });
 await assert.rejects(setupPhoneAccess({}, async () => { throw Error('must not request'); }), /required/);
});
