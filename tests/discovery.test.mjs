import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const moduleUrl=source=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const typesUrl=moduleUrl(await readFile(new URL('../src/lib/types.ts',import.meta.url),'utf8'));
const source=(await readFile(new URL('../src/lib/discovery.ts',import.meta.url),'utf8')).replace('"./types"',JSON.stringify(typesUrl));
const {readDiscoveryFilters:read,changeDiscoveryFilters:change,discoveryHref:href}=await import(moduleUrl(source));
test('discovery defaults separate listing recency from catalog offer ordering',()=>{
 assert.equal(read(new URLSearchParams(),'listings').sort,'newest');
 assert.equal(read(new URLSearchParams(),'catalog').sort,'offers');
 assert.equal(read(new URLSearchParams('c=우사기'),'catalog').c,'');
});
test('repeated or unsupported controls never become active filters',()=>{
 const value=read(new URLSearchParams('f=A&f=B&c=C&type=__proto__&sort=price-asc&sort=price-desc&q=a&q=b'),'catalog');
 assert.deepEqual(value,{f:'',c:'',type:'',q:'',sort:'offers'});
});
test('changing genre clears the old character while retaining search, category and ordering',()=>{
 const initial=read(new URLSearchParams('f=치이카와&c=우사기&type=plush&q=인형&sort=price-asc'),'catalog');
 const next=change(initial,{f:'보컬로이드'});
 assert.deepEqual(next,{...initial,f:'보컬로이드',c:''});assert.equal(initial.c,'우사기');
 assert.equal(change(initial,{f:''}).c,'');
 assert.equal(change(initial,{type:'mascot'}).c,'우사기');
});
test('shareable filter URLs round trip the same state and omit default order',()=>{
 const value=read(new URLSearchParams('f=치이카와&c=우사기&type=plush&q=%25_&sort=price-desc'),'catalog');
 const url=new URL(href('/catalog',value),'https://oshi.market');
 assert.deepEqual(read(url.searchParams,'catalog'),value);
 assert.equal(href('/browse',read(new URLSearchParams(),'listings')),'/browse');
 assert.equal(href('/catalog',read(new URLSearchParams(),'catalog')),'/catalog');
});
