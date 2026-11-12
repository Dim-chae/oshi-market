import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const output = ts.transpileModule(readFileSync('src/lib/phone/security.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { normalizeMobile, phoneDigest, newCode, smsMode } = await import(`data:text/javascript;base64,${Buffer.from(output).toString('base64')}`);
test('domestic and international spelling share one phone identity', () => {
  assert.equal(normalizeMobile('+82 10-1234-5678'), normalizeMobile('01012345678'));
  for (const input of ['', '0212345678', '010123456789', {}, null]) assert.throws(() => normalizeMobile(input));
  assert.equal(phoneDigest('secret', 'phone:01012345678').length, 64);
  assert.notEqual(phoneDigest('secret', 'phone:01012345678'), phoneDigest('other', 'phone:01012345678'));
  for (let n=0;n<100;n++) assert.match(newCode(), /^\d{6}$/);
});
test('production cannot fall back to logged OTPs', () => {
  assert.throws(() => smsMode({ NODE_ENV: 'production' }));
  assert.equal(smsMode({ NODE_ENV: 'development' }), 'test');
  assert.equal(smsMode({ NODE_ENV: 'production', SOLAPI_API_KEY: 'key', SOLAPI_API_SECRET: 'secret', SOLAPI_SENDER: 'sender' }), 'live');
});
