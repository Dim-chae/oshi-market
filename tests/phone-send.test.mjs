import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import ts from 'typescript';
const compile = file => ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const security = moduleUrl(compile('src/lib/phone/security.ts'));
const { sendCode } = await import(moduleUrl(compile('src/lib/phone/send.ts').replace("'./security'", JSON.stringify(security))));
process.env.SOLAPI_API_KEY = 'test-key';
process.env.SOLAPI_API_SECRET = 'test-secret';
process.env.SOLAPI_SENDER = '0212345678';
test('SMS requests use provider HMAC and only accept one registered message', async () => {
 const original = globalThis.fetch;
 try {
  globalThis.fetch = async (url, options) => {
   assert.equal(url, 'https://api.solapi.com/messages/v4/send-many/detail');
   const auth = options.headers.Authorization;
   const date = /date=([^,]+)/.exec(auth)[1], salt = /salt=([^,]+)/.exec(auth)[1];
   assert.ok(auth.endsWith('signature=' + createHmac('sha256', 'test-secret').update(date + salt).digest('hex')));
   assert.deepEqual(JSON.parse(options.body).messages, [{ to: '01012345678', from: '0212345678', text: '[오시마켓] 인증번호 123456 (5분 이내 입력)', type: 'SMS' }]);
   return Response.json({ groupInfo: { count: { registeredSuccess: 1 } }, failedMessageList: [] });
  };
  await sendCode('01012345678', '123456');
 } finally { globalThis.fetch = original; }
});
test('provider HTTP, partial and invalid responses cannot pretend SMS was sent', async () => {
 const original = globalThis.fetch;
 try {
  for (const response of [new Response('', { status: 503 }), Response.json({}), Response.json({ groupInfo: { count: { registeredSuccess: 1 } }, failedMessageList: [{ statusCode: '3040' }] })]) {
   globalThis.fetch = async () => response;
   await assert.rejects(sendCode('01012345678', '123456'));
  }
 } finally { globalThis.fetch = original; }
});
