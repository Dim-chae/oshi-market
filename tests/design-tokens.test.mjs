import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('../src/', import.meta.url).pathname;
const files = [];
for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.tsx')) files.push(join(entry.parentPath ?? entry.path, entry.name));
}
const sources = await Promise.all(files.map(async file => ({ file: file.slice(root.length), text: await readFile(file, 'utf8') })));
const offenders = pattern => sources.filter(({ text }) => pattern.test(text)).map(({ file }) => file);
const css = await readFile(new URL('../src/app/globals.css', import.meta.url), 'utf8');

test('globals define the reference palette and named text sizes', () => {
  for (const token of ['--color-ink: #222222', '--color-sub: #737373', '--color-line: #ebebeb', '--color-bg: #f4f4f4', '--color-point: #e8384f', '--text-2xs: 11px', '--text-meta: 13px', '--text-md: 15px']) {
    assert.ok(css.includes(token), token);
  }
});

test('screens use named text sizes and one grey instead of ad hoc values', () => {
  assert.deepEqual(offenders(/text-\[(10|11|13|15)px\]/), []);
  assert.deepEqual(offenders(/text-ink\/\d+/), []);
});

test('screens use no decorative shadows', () => {
  assert.deepEqual(offenders(/\bshadow-(sm|md|lg|xl|2xl)\b/), []);
});

test('selected tabs and chips keep the same font weight as unselected ones', async () => {
  // 선택 상태(검정·흰 바탕, 검정 테두리) 쪽에만 굵기를 더하는 삼항식
  const selectedBold = /\?\s*"(?=[^"]*\b(?:bg-ink|bg-card|bg-accent|border-ink)\b)[^"]*\bfont-(?:bold|semibold|medium)\b[^"]*"\s*:/;
  assert.deepEqual(offenders(selectedBold), []);
  const tabs = await readFile(new URL('../src/components/MarketNavigation.tsx', import.meta.url), 'utf8');
  assert.match(tabs, /px-2\.5 text-md font-bold focus-visible/);
  assert.doesNotMatch(tabs, /border-ink font-bold/);
});

test('listing cards show posting age beside the price', async () => {
  const card = await readFile(new URL('../src/components/ListingCard.tsx', import.meta.url), 'utf8');
  assert.match(card, /data-item-price[\s\S]*data-item-ago[\s\S]*timeAgo\(listing\.createdAt\)[\s\S]*<h3/);
});

test('screens never chain words with a middle-dot separator', () => {
  assert.deepEqual(offenders(/ · /), []);
});

test('home banner has no eyebrow, sparkle or decorative arrow', async () => {
  const home = await readFile(new URL('../src/components/HomeDiscovery.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(home, /OSHI MARKET|tracking-\[|↗|m284 65/);
  assert.doesNotMatch(home, /border border-line/);
});

test('condition grades are plain text and result headers carry no count', async () => {
  const grades = await readFile(new URL('../src/components/GradeChips.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(grades, /bg-|rounded/);
  const toolbar = await readFile(new URL('../src/components/ResultsToolbar.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(toolbar, /count/);
});

test('listing cards lead with the price and only catalog-linked listings carry a wish heart', async () => {
  const card = await readFile(new URL('../src/components/ListingCard.tsx', import.meta.url), 'utf8');
  assert.ok(card.indexOf('data-item-price') < card.indexOf('<h3'), 'price before title');
  assert.ok(card.indexOf('<h3') < card.indexOf('data-item-franchise'), 'genre after title');
  assert.match(card, /listing\.productId && .*<CardWish/);
  assert.doesNotMatch(card, /<Link[^>]*>[\s\S]*<CardWish[\s\S]*<\/Link>/, 'wish button sits outside the card link');
});

test('home banner and shortcuts use listing photos instead of drawn art or slogans', async () => {
  const home = await readFile(new URL('../src/components/HomeDiscovery.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(home, /<svg|GoodsIcon|좋아하는 굿즈|굿즈 찾기/);
  assert.match(home, /showcase &&/);
  const thumb = await readFile(new URL('../src/components/Thumb.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(thumb, /<svg/);
});
