import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { notificationOptionsPending, notificationOptionsMigrationSql, setupNotificationOptions } from '../scripts/notification-options-setup.mjs';

const pending = { prerequisites: true, secure: true, column_count: 0, filter_ready: false };
const ready = { ...pending, column_count: 3, filter_ready: true };
test('notification migration rejects partial, malformed or insecure states', () => {
  assert.equal(notificationOptionsPending(pending), true);
  assert.equal(notificationOptionsPending(ready), false);
  for (const state of [null, { ...pending, secure: false }, { ...pending, prerequisites: false }, { ...pending, column_count: 1 }, { ...ready, filter_ready: false }]) assert.throws(() => notificationOptionsPending(state));
  const sql = notificationOptionsMigrationSql();
  assert.match(sql, /pg_advisory_xact_lock\(74632,56\)/);
  assert.match(sql, /Notification options schema changed/);
  assert.doesNotMatch(sql, /trade_verification|identity_verifications/);
});
test('notification setup inspects read-only, applies once and verifies the result', async () => {
  const calls = [];
  const request = async (_url, options) => {
    calls.push(JSON.parse(options.body));
    return Response.json(calls.length === 1 ? [pending] : calls.length === 2 ? [] : [ready]);
  };
  assert.deepEqual(await setupNotificationOptions({ SUPABASE_ACCESS_TOKEN: 'dummy' }, 'apply', request), { pending: false, applied: true });
  assert.deepEqual(calls.map(call => call.read_only), [true, false, true]);
  let reads = 0;
  assert.deepEqual(await setupNotificationOptions({ SUPABASE_ACCESS_TOKEN: 'dummy' }, 'apply', async () => { reads++; return Response.json([ready]); }), { pending: false, applied: false });
  assert.equal(reads, 1);
  assert.deepEqual(await setupNotificationOptions({ SUPABASE_ACCESS_TOKEN: 'dummy' }, 'inspect', async (_url, options) => { assert.equal(JSON.parse(options.body).read_only, true); return Response.json([pending]); }), { pending: true, applied: false });
});
test('lost mutation response is not retried automatically', async () => {
  let calls = 0;
  await assert.rejects(setupNotificationOptions({ SUPABASE_ACCESS_TOKEN: 'dummy' }, 'apply', async () => { if (++calls === 1) return Response.json([pending]); throw Error('network lost'); }), /inspect schema before retrying/);
  assert.equal(calls, 2);
});
test('deployment prepares notification options before publishing matching UI', () => {
  const workflow = parse(readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8'));
  const steps = workflow.jobs.deploy.steps;
  const index = steps.findIndex(step => step.run === 'node scripts/notification-options-setup.mjs apply');
  assert.ok(index > -1 && index < steps.findIndex(step => step.run === 'npm run deploy'));
  assert.equal(steps[index].env.SUPABASE_ACCESS_TOKEN, '${{ secrets.SUPABASE_ACCESS_TOKEN }}');
});
