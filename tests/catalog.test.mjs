import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBrowseCatalog, isCatalogReady } from '../src/lib/catalog.ts';

const product = (id, photo, pending = false) => ({ id, name: `상품 ${id}`, photo, pending });
const listing = (id, price, extra = {}) => ({ id, price, photos: [`매물사진 ${id}`], ...extra });

test('only approved products with a nonempty representative photo are catalog ready', () => {
  for (const photo of [undefined, '', '   ']) assert.equal(isCatalogReady(product('p', photo)), false);
  assert.equal(isCatalogReady(product('p', '대표사진', true)), false);
  assert.equal(isCatalogReady(product('p', '대표사진')), true);
});

test('prepared products group exact product IDs and use catalog photos independently of listing photos', () => {
  const a = product('a', '대표사진 a'), b = product('b', '대표사진 b');
  const result = buildBrowseCatalog([
    { listing: listing('1', 12000), product: a },
    { listing: listing('2', 9000), product: a },
    { listing: listing('3', 7000), product: b },
  ]);
  assert.deepEqual(result.products.map(p => [p.product.id, p.listingCount, p.minPrice, p.photo]),
    [['a', 2, 9000, '대표사진 a'], ['b', 1, 7000, '대표사진 b']]);
  assert.equal(result.listings.length, 0);
});

test('unprepared, pending and unlinked listings stay visible with names and their own photos', () => {
  const original = listing('1', 12000, { productId: 'a' });
  const result = buildBrowseCatalog([
    { listing: original, product: product('a') },
    { listing: listing('2', 10000), product: product('b', 'pending photo', true) },
    { listing: listing('3', 8000, { title: '직접 입력 상품' }) },
  ]);
  assert.deepEqual(result.listings.map(l => [l.id, l.title, l.photos[0]]),
    [['1', '상품 a', '매물사진 1'], ['2', '상품 b', '매물사진 2'], ['3', '직접 입력 상품', '매물사진 3']]);
  assert.equal(result.products.length, 0);
  assert.equal(original.title, undefined);
});

test('matching free listing titles are not treated as an approved exact product match', () => {
  const result = buildBrowseCatalog(['1', '2'].map(id => ({ listing: listing(id, 10000, { title: '같은 이름' }) })));
  assert.equal(result.listings.length, 2);
  assert.equal(result.products.length, 0);
  assert.deepEqual(buildBrowseCatalog([]), { products: [], listings: [] });
});
