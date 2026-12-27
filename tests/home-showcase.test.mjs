import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const load = async path => import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(await readFile(new URL(path, import.meta.url), 'utf8'), {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
const {photoFirst, pickShowcase, typeCovers} = await load('../src/lib/home-showcase.ts');
const {timeAgo} = await load('../src/lib/format.ts');
const item = (id, franchiseName, photos = [], extra = {}) => ({name:id, searchTerms:[], listing:{id, franchiseName, photos, goodsType:'plush', isSet:false, createdAt:'2026-11-01T00:00:00Z', ...extra}});

test('photo listings move ahead while each group keeps its order', () => {
  const rows = [item('a','x'), item('b','x',['b.jpg']), item('c','x'), item('d','x',['d.jpg'])];
  assert.deepEqual(photoFirst(rows).map(r => r.listing.id), ['b','d','a','c']);
});

test('showcase picks the genre with the most photo listings and hides without photos', () => {
  assert.equal(pickShowcase([item('a','치이카와'), item('b','산리오')]), null);
  const rows = [item('a','산리오',['s.jpg']), item('b','치이카와',['1.jpg'],{createdAt:'2026-11-01T00:00:00Z'}), item('c','치이카와',['2.jpg'],{createdAt:'2026-11-03T00:00:00Z'}), item('d','치이카와'), item('e','세트',['x.jpg'],{isSet:true})];
  assert.deepEqual(pickShowcase(rows), {franchise:'치이카와', count:3, photos:['2.jpg','1.jpg']});
});

test('type shortcuts use the newest photo of each type only', () => {
  const rows = [item('a','x',['old.jpg']), item('b','x',['new.jpg'],{createdAt:'2026-12-01T00:00:00Z'}), item('c','x',[],{goodsType:'badge'})];
  assert.deepEqual(typeCovers(rows, ['plush','badge']), {plush:'new.jpg'});
});

test('posting age reads like a secondhand market', () => {
  const now = Date.parse('2026-12-27T12:00:00Z');
  assert.deepEqual(['2026-12-27T11:59:40Z','2026-12-27T11:15:00Z','2026-12-27T09:00:00Z','2026-12-25T12:00:00Z','2026-12-10T12:00:00Z','2026-10-01T12:00:00Z','2024-12-01T12:00:00Z'].map(t => timeAgo(t, now)), ['방금 전','45분 전','3시간 전','2일 전','2주 전','2달 전','2년 전']);
});
