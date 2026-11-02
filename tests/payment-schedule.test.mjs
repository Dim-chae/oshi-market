import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
const workflow=parse(readFileSync(new URL('../.github/workflows/payments-reconcile.yml',import.meta.url),'utf8'));
test('reconciliation schedule is gated until payment activation and does not check out source or expose secrets',()=>{
 assert.equal(workflow.on.schedule[0].cron,'*/10 * * * *');
 assert.equal(workflow.jobs.reconcile.if,"vars.NEXT_PUBLIC_TEST_PAYMENTS_ENABLED == 'true'");
 assert.deepEqual(workflow.permissions,{});
 assert.equal(workflow.concurrency['cancel-in-progress'],false);
 const step=workflow.jobs.reconcile.steps[0];
 assert.match(step.run,/--max-time 55/);assert.match(step.run,/--fail/);
 assert.match(step.run,/https:\/\/oshi\.market\/api\/payments\/reconcile/);
 assert.equal(step.env.RECONCILE_SECRET,'${{ secrets.PAYMENTS_RECONCILE_SECRET }}');
 assert.ok(!/echo.*\$RECONCILE_SECRET/.test(step.run));
});
