import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const source = ts.transpileModule(readFileSync(new URL('../src/lib/support-contact.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { supportEmail } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('contact stays unavailable for missing or unsafe mailbox values', () => {
  for (const value of ['', ' ', 'not-an-email', 'help@example.invalid?subject=x', 'help@example.invalid\r\nBcc:other@example.invalid', '<help@example.invalid>']) {
    assert.equal(supportEmail(value), null);
  }
});
test('configured mailbox is trimmed without inventing a fallback contact', () => {
  assert.equal(supportEmail(' help@example.invalid '), 'help@example.invalid');
});

test('production Worker contact reaches the existing runtime validator', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.equal(config.vars.SITE_SUPPORT_EMAIL, 'support@oshi.market');
  assert.ok(config.compatibility_flags.includes('nodejs_compat'));
  assert.ok(config.compatibility_date >= '2025-04-01');
  const previous = process.env.SITE_SUPPORT_EMAIL;
  try {
    process.env.SITE_SUPPORT_EMAIL = config.vars.SITE_SUPPORT_EMAIL;
    assert.equal(supportEmail(), 'support@oshi.market');
    delete process.env.SITE_SUPPORT_EMAIL;
    assert.equal(supportEmail(), null);
  } finally {
    if (previous === undefined) delete process.env.SITE_SUPPORT_EMAIL;
    else process.env.SITE_SUPPORT_EMAIL = previous;
  }
});
