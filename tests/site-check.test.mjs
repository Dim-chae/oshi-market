import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { readFileSync } from 'node:fs';
import { siteOrigin, checkSite } from '../scripts/site-check.mjs';

test('availability check rejects insecure external origins, credentials and URL data', () => {
  for (const value of ['http://oshi.market', 'https://user:secret@oshi.market', 'https://oshi.market/support', 'https://oshi.market?key=secret', 'file:///tmp/site', 'https://oshi.market#token']) assert.throws(() => siteOrigin(value));
  assert.equal(siteOrigin(), 'https://oshi.market');
  assert.equal(siteOrigin('http://127.0.0.1:45432'), 'http://127.0.0.1:45432');
});

test('availability check uses read-only requests, rejects redirects and non-HTML failures', async () => {
  const calls = [];
  const results = await checkSite(undefined, async (url, options) => {
    calls.push({ url, options });
    const status = url.pathname === '/login' ? 302 : 200;
    return new Response(null, { status, headers: { 'content-type': url.pathname === '/search' ? 'application/json' : 'text/html', 'strict-transport-security': 'max-age=86400' } });
  });
  assert.deepEqual(results.map(r => r.ok), [true, false, false, true]);
  for (const { options } of calls) {
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'manual');
    assert.ok(options.signal instanceof AbortSignal);
  }
});

test('availability check reports missing HSTS and network failures without response content', async () => {
  const missing = await checkSite(undefined, async () => new Response(null, { headers: { 'content-type': 'text/html' } }));
  assert.ok(missing.every(r => !r.ok && !r.hsts));
  for (const value of ['max-age=0', 'max-age=86400invalid']) {
    const invalid = await checkSite(undefined, async () => new Response(null, { headers: { 'content-type': 'text/html', 'strict-transport-security': value } }));
    assert.ok(invalid.every(r => !r.ok && !r.hsts));
  }
  const failed = await checkSite(undefined, async () => { throw Error('secret response'); });
  assert.ok(failed.every(r => !r.ok && r.status === null));
  assert.ok(!JSON.stringify(failed).includes('secret'));
  const local = await checkSite('http://localhost:45432', async () => new Response(null, { headers: { 'content-type': 'text/html' } }));
  assert.ok(local.every(r => r.ok));
});

test('scheduled availability checks require explicit activation and never build or use secrets', () => {
  const source = readFileSync(new URL('../.github/workflows/site-check.yml', import.meta.url), 'utf8');
  const workflow = parse(source);
  assert.equal(workflow.permissions.contents, 'read');
  assert.equal(workflow.on.schedule[0].cron, '7,22,37,52 * * * *');
  assert.equal(workflow.jobs.check.if, "github.event_name == 'workflow_dispatch' || vars.SITE_MONITOR_ENABLED == 'true'");
  assert.deepEqual(workflow.jobs.check.steps.filter(step => step.run).map(step => step.run), ['node scripts/site-check.mjs']);
  assert.doesNotMatch(source, /secrets\./);
});
