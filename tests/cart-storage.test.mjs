import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
async function load(name){const source=readFileSync(new URL(`../src/lib/${name}.ts`,import.meta.url),'utf8');const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);}
const {parseCartIds,parseCartShipping}=await load('cart-storage');
const {checkoutRequestId}=await load('checkout-request');
test('corrupt cart storage cannot crash rendering or inject invalid shipping methods',()=>{
 for(const raw of ['null','{}','false','broken'])assert.deepEqual(parseCartIds(raw),[]);
 assert.deepEqual(parseCartIds('["a","a",12,null,"",{},"b,c","b"]'),['a','b']);
 assert.deepEqual(parseCartShipping('{"seller":"half","other":"normal","invalid":"anything"}'),{seller:'half',other:'normal'});
 for(const raw of ['null','[]','broken'])assert.deepEqual(parseCartShipping(raw),{});
});
test('same buyer and submitted payload reuse request after reload; changed inputs use a new request',()=>{
 let raw=null,n=0;const storage={getItem:()=>raw,setItem:(_,value)=>{raw=value;}};
 const create=()=>`00000000-0000-0000-0000-${String(++n).padStart(12,'0')}`;
 const first=checkoutRequestId('buyer',{groups:['a']},null,storage,create);
 assert.deepEqual(checkoutRequestId('buyer',{groups:['a']},null,storage,create),first);
 assert.notEqual(checkoutRequestId('other',{groups:['a']},null,storage,create).id,first.id);
 assert.notEqual(checkoutRequestId('buyer',{groups:['b']},first,storage,create).id,first.id);
});
test('blocked or malformed session storage still preserves same-page idempotency',()=>{
 const storage={getItem:()=>{throw Error('blocked');},setItem:()=>{throw Error('blocked');}};
 const first=checkoutRequestId('buyer',{groups:[]},null,storage,()=> 'request');
 assert.equal(checkoutRequestId('buyer',{groups:[]},first,storage,()=> 'other'),first);
 assert.equal(checkoutRequestId('buyer',{},null,{getItem:()=>'{broken',setItem:()=>{}},()=> 'fresh').id,'fresh');
});
const {readCheckoutRequest}=await load('checkout-request');
test('pending checkout recovery is buyer scoped and rejects malformed stored payloads',()=>{
 let raw;const storage={getItem:()=>raw,setItem:(_,value)=>raw=value};
 const payload={payment:'direct',pg:false,groups:[{p_seller_id:'seller',p_listing_ids:['item']}]};
 const request=checkoutRequestId('buyer',payload,null,storage,()=> '00000000-0000-0000-0000-000000000001');
 assert.deepEqual(readCheckoutRequest('buyer',storage),{request,payload});
 assert.equal(readCheckoutRequest('other',storage),null);
 for(const value of [null,{}, {id:request.id,fingerprint:'broken'},{id:request.id,fingerprint:JSON.stringify(['buyer',{payment:'direct',pg:false,groups:[null]}])}]){
  raw=JSON.stringify(value);assert.equal(readCheckoutRequest('buyer',storage),null);
 }
});
