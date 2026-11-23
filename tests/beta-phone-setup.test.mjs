import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupBetaPhone } from '../scripts/beta-phone-setup.mjs';
const env = { SUPABASE_ACCESS_TOKEN: 'test-token' };
test('beta deployment skips complete schemas and refuses partial state', async () => {
 let requests = 0;
 await setupBetaPhone(env, async () => { requests++; return Response.json([{ applied: true, complete: true }]); });
 assert.equal(requests, 4);
 await assert.rejects(setupBetaPhone(env, async () => Response.json([{ applied: true, complete: false }])), /Partial beta schema/);
 await assert.rejects(setupBetaPhone({}, async () => { throw Error('must not request'); }), /required/);
});
test('beta deployment applies and rechecks each new migration', async () => {
 const responses = Array.from({ length: 4 }, () => [[{ applied: false, complete: false }], [], [{ applied: true, complete: true }]]).flat();
 const sql = [];
 await setupBetaPhone(env, async (_, options) => { sql.push(JSON.parse(options.body).query); return Response.json(responses.shift()); });
 assert.match(sql[1], /create table public.phone_verifications/);
 assert.match(sql[4], /p_depositor_name/);
 assert.match(sql[7], /create table public.trader_reports/);
 assert.match(sql[10], /policy withdrawal_access on public.phone_send_limits/);
 assert.equal(responses.length, 0);
});
