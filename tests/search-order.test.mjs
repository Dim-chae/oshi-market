import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../src/lib/search-order.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const {parseSearchOrder,orderSearchResults}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const item=(id,price,createdAt='2026-11-01T00:00:00Z')=>({name:id,listing:{id,price,createdAt}});
const ids=rows=>rows.map(row=>row.listing.id);
test('sort parameters accept only supported scalar values',()=>{
 for(const value of ['newest','price-asc','price-desc'])assert.equal(parseSearchOrder(value),value);
 for(const value of [undefined,null,'unknown',['price-asc'],'__proto__'])assert.equal(parseSearchOrder(value),'newest');
});
test('newest order is deterministic and does not mutate cached candidates',()=>{
 const rows=[item('z',10),item('b',20,'2026-11-02T00:00:00Z'),item('a',20,'2026-11-02T00:00:00Z')];
 assert.deepEqual(ids(orderSearchResults(rows,'newest',120)),['a','b','z']);
 assert.deepEqual(ids(rows),['z','b','a']);
});
test('both price directions use newest as the tie breaker',()=>{
 const rows=[item('old',10),item('high',20),item('new',10,'2026-11-02T00:00:00Z')];
 assert.deepEqual(ids(orderSearchResults(rows,'price-asc',120)),['new','old','high']);
 assert.deepEqual(ids(orderSearchResults(rows,'price-desc',120)),['high','new','old']);
});
test('sorting precedes the result limit so cheaper older candidates are included',()=>{
 const rows=Array.from({length:120},(_,i)=>item(`expensive-${i}`,20000));
 rows.push(item('older-cheap',1000,'2026-10-01T00:00:00Z'));
 const selected=orderSearchResults(rows,'price-asc',120);
 assert.equal(selected.length,120);assert.equal(selected[0].listing.id,'older-cheap');
});
test('empty results remain empty for every supported order',()=>{
 for(const value of ['newest','price-asc','price-desc'])assert.deepEqual(orderSearchResults([],value,120),[]);
});
