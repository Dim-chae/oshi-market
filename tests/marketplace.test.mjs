import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const orderUrl = moduleUrl(await readFile(new URL('../src/lib/search-order.ts', import.meta.url), 'utf8'));
const source = (await readFile(new URL('../src/lib/marketplace.ts', import.meta.url), 'utf8')).replace('"./search-order"', JSON.stringify(orderUrl));
const {selectMarketplaceListings: select, marketplaceCharacters: characters} = await import(moduleUrl(source));
const item = (id, extra={}, name='같은 상품') => ({name, searchTerms:['TEST-001'], listing:{id,productId:'p',franchiseName:'장르',character:'캐릭터',goodsType:'plush',price:1000,status:'active',quantity:1,createdAt:'2026-11-01',isSet:false,setFranchises:[],setCharacters:[],...extra}});
test('linked and free offers remain individual even with the same title and product', () => {
 const rows=[item('a'), item('b'), item('c',{productId:undefined})], copy=structuredClone(rows);
 assert.deepEqual(select(rows).map(x=>x.listing.id),['a','b','c']); assert.deepEqual(rows,copy);
});
test('genre, character and goods filters use listing metadata without a catalog product', () => {
 const rows=[item('a',{productId:undefined}),item('b',{character:'다른'}),item('c',{goodsType:'figure'}),item('d',{franchiseName:'다른'})];
 assert.deepEqual(select(rows,{franchise:'장르',character:'캐릭터',type:'plush'}).map(x=>x.listing.id),['a']);
});
test('sets match their recorded genres and characters once and contribute one count per character', () => {
 const row=item('set',{isSet:true,setFranchises:['장르','다른'],setCharacters:['캐릭터','캐릭터','둘째']});
 assert.equal(select([row],{franchise:'다른',character:'둘째'}).length,1);
 assert.deepEqual(characters([row],'다른'),[{name:'둘째',count:1},{name:'캐릭터',count:1}]);
});
test('keyword matching is AND, case independent, literal and supports canonical search metadata', () => {
 const rows=[item('a',{},'공통 %_ 이름'),item('b',{},'공통 다른 이름')];
 assert.deepEqual(select(rows,{query:'test-001 %_ 공통'}).map(x=>x.listing.id),['a']);
 assert.equal(select(rows,{query:'x'.repeat(201)}).length,0);
});
test('price and newest ordering remain stable and hide unavailable stock', () => {
 const rows=[item('a',{price:3000}),item('b',{price:1000}),item('c',{price:1000,createdAt:'2026-11-02'}),item('sold',{status:'sold'}),item('empty',{quantity:0})];
 assert.deepEqual(select(rows,{order:'price-asc'}).map(x=>x.listing.id),['c','b','a']);
 assert.deepEqual(select(rows,{order:'price-desc'}).map(x=>x.listing.id),['a','c','b']);
});
test('search finds matching offers beyond the home feed limit', () => {
 const rows=Array.from({length:600},(_,i)=>item(String(i),{}, i===599?'과거 매물':'일반'));
 assert.equal(select(rows,{query:'과거 매물'})[0].listing.id,'599');
});
