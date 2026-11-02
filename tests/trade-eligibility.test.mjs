import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const source=ts.transpileModule(readFileSync(new URL('../src/lib/trade-eligibility.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const {parseTradeEligibility,tradeAllowed,tradeVerificationEnabled}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
test('missing and non-boolean verification replies cannot grant trade access',()=>{
 for(const value of [null,undefined,[],{},true,{identity_verified:'true',bank_verified:true},{identity_verified:true}]){
  assert.equal(parseTradeEligibility(value),null);assert.equal(tradeAllowed(parseTradeEligibility(value),'buy'),false);
 }
});
test('buying requires identity and selling also requires a verified bank',()=>{
 const identityOnly=parseTradeEligibility({identity_verified:true,bank_verified:false});
 assert.equal(tradeAllowed(identityOnly,'buy'),true);assert.equal(tradeAllowed(identityOnly,'sell'),false);
 assert.equal(tradeAllowed({identityVerified:false,bankVerified:true},'buy'),false);
 assert.equal(tradeAllowed(parseTradeEligibility({identity_verified:true,bank_verified:true}),'sell'),true);
});

test('verification UI activates only for an explicit true setting',()=>{
 for(const value of ['', 'false', '1', 'TRUE'])assert.equal(tradeVerificationEnabled(value),false);
 assert.equal(tradeVerificationEnabled('true'),true);
});
