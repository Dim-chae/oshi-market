import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const compile = path => ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const url = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const moduleSource = compile('../src/lib/order-state.ts').replace('"./types"',JSON.stringify(url(compile('../src/lib/types.ts'))));
const {canShipOrder,needsSellerOrder,needsBuyerOrder,orderStatusLabel}=await import(url(moduleSource));
const order = (direct_payment_status,extra={})=>({status:'accepted',payment_method:'direct',direct_payment_status,ship_change_fee:null,...extra});
test('buyer payment report is not shipping permission and missing payment data fails closed',()=>{
  for(const state of ['awaiting_payment','payment_reported','legacy_unverified',null,undefined]) assert.equal(canShipOrder(order(state)),false);
  assert.equal(canShipOrder(order('confirmed')),true);
  assert.equal(canShipOrder(order(null,{payment_method:'safe'})),true);
  assert.equal(canShipOrder(order('confirmed',{status:'cancelled'})),false);
});
test('buyer and seller tasks follow the payment actor rather than acceptance alone',()=>{
  assert.equal(needsSellerOrder(order('awaiting_payment')),false);
  assert.equal(needsBuyerOrder(order('awaiting_payment')),true);
  assert.equal(needsSellerOrder(order('payment_reported')),true);
  assert.equal(needsBuyerOrder(order('payment_reported')),false);
  assert.equal(needsSellerOrder(order('confirmed')),true);
  assert.equal(needsBuyerOrder(order('confirmed')),false);
});
test('direct status labels distinguish reports from confirmation without promising refunds',()=>{
  assert.equal(orderStatusLabel(order('awaiting_payment')),'입금 대기');
  assert.equal(orderStatusLabel(order('payment_reported')),'입금 확인 대기');
  assert.equal(orderStatusLabel(order('confirmed')),'발송 준비 중');
  assert.equal(orderStatusLabel(order(null)),'입금 상태 확인 필요');
  for(const status of ['declined','cancelled','expired']) assert.ok(!orderStatusLabel(order(null,{status})).includes('환불'));
});
