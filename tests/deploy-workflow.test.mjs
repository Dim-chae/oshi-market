import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';

const workflow = parse(readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8'));
test('runner image stays compatible with the pinned Playwright browser dependencies', () => {
  assert.equal(workflow.jobs.check['runs-on'], 'ubuntu-24.04');
  assert.equal(workflow.jobs.deploy['runs-on'], 'ubuntu-24.04');
});
test('production deployment is restricted to main after all checks', () => {
  assert.deepEqual(workflow.on.push.branches, ['main']);
  assert.equal(workflow.jobs.deploy.needs, 'check');
  assert.equal(workflow.jobs.deploy.if, "github.ref == 'refs/heads/main' && github.event_name != 'pull_request'");
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  const runs = workflow.jobs.check.steps.map((step) => step.run);
  for (const command of ['npx tsc --noEmit', 'npm run lint', 'npm test', 'npm run test:db', 'npm run test:ui']) assert.ok(runs.includes(command));
});
test('only deployment step receives Cloudflare credentials', () => {
  assert.equal(workflow.jobs.check.env, undefined);
  assert.ok(workflow.jobs.deploy.env.NEXT_PUBLIC_SUPABASE_URL);
  for (const step of workflow.jobs.deploy.steps) {
    if (step.run === 'npm run deploy') {
      assert.equal(step.env.CLOUDFLARE_API_TOKEN, '${{ secrets.CLOUDFLARE_API_TOKEN }}');
      assert.equal(step.env.CLOUDFLARE_ACCOUNT_ID, '${{ secrets.CLOUDFLARE_ACCOUNT_ID }}');
    } else assert.equal(step.env?.CLOUDFLARE_API_TOKEN, undefined);
  }
});

test('private repository deployment uses repository configuration without a paid environment', () => {
  for (const [name, job] of Object.entries(workflow.jobs)) {
    assert.equal(job.environment, undefined, `${name} must not depend on GitHub Environments`);
  }
  assert.deepEqual(workflow.jobs.deploy.env, {
    NEXT_PUBLIC_SUPABASE_URL: '${{ vars.NEXT_PUBLIC_SUPABASE_URL }}',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '${{ vars.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY }}',
    NEXT_PUBLIC_TRADE_VERIFICATION_ENABLED: '${{ vars.NEXT_PUBLIC_TRADE_VERIFICATION_ENABLED }}',
    NEXT_PUBLIC_TEST_PAYMENTS_ENABLED: '${{ vars.NEXT_PUBLIC_TEST_PAYMENTS_ENABLED }}',
  });
});


test('recent trade schema is prepared with management credentials before deploying the app', () => {
  const steps = workflow.jobs.deploy.steps;
  const prepare = steps.findIndex(step => step.run === 'node scripts/recent-trades-setup.mjs apply');
  assert.ok(prepare > -1 && prepare < steps.findIndex(step => step.run === 'npm run deploy'));
  assert.equal(steps[prepare].env.SUPABASE_ACCESS_TOKEN, '${{ secrets.SUPABASE_ACCESS_TOKEN }}');
});
