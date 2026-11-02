import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/shipping-validation.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { nameError, phoneError, addressError, pickupError, normalizePhone, shippingRpcError } =
  await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

test('recipient name accepts international letters but rejects empty, numeric, controls and overlong input', () => {
  for (const value of ['김', '홍길동', 'Anne-Marie O’Neil', '李小龍', 'أحمد']) assert.equal(nameError(value), '', value);
  for (const value of ['', ' ', '123', '😀', '홍\n길동', '가'.repeat(51)]) assert.ok(nameError(value), value);
});
test('domestic mobile, landline and internet phone formats are normalized without swallowing invalid characters', () => {
  for (const value of ['010-1234-5678', '02-123-4567', '031 123 4567', '070-1234-5678', '0507-1234-5678']) assert.equal(phoneError(value), '', value);
  for (const value of ['', '123', '0101234567', '010abcd5678', '010\n12345678', '+821012345678', '99912345678']) assert.ok(phoneError(value), value);
  assert.equal(normalizePhone('010-1234 5678'), '01012345678');
});
test('address and pickup reject placeholders, controls and oversized values', () => {
  assert.equal(addressError('서울 중구 세종대로 110'), '');
  for (const value of ['', '아무데나', '12345678', '서울 중구\n세종대로 110', '가'.repeat(201)+'1']) assert.ok(addressError(value));
  assert.equal(pickupError('테스트역점'), '');
  for (const value of ['', 'a', '123', '역\n점', '가'.repeat(101)]) assert.ok(pickupError(value));
  assert.ok(shippingRpcError('invalid recipient phone'));
  assert.equal(shippingRpcError('listing not available'), '');
});
