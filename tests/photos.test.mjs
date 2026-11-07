import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = ts.transpileModule(readFileSync(new URL('../src/lib/photos.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
function setup({ failAt, encodeFailure = false, contextFailure = false, cleanupFailure = false } = {}) {
  const calls = { decoded: 0, closed: 0, uploads: [], removed: [], sizes: [] };
  const failure = new Error('storage unavailable');
  const storage = {
    async upload(path) { calls.uploads.push(path); assert.equal(calls.closed, calls.uploads.length); return { error: calls.uploads.length === failAt ? failure : null }; },
    getPublicUrl(path) { return { data: { publicUrl: `https://storage.test/${path}` } }; },
    async remove(paths) { calls.removed.push(...paths); if (cleanupFailure) throw Error('cleanup unavailable'); return { error: null }; },
  };
  const exports = {};
  runInNewContext(source, {
    exports, require: name => name === "./dev-supabase" ? { canonicalPhotoUrl: url => url } : ({ supabase: { storage: { from: () => storage } } }),
    crypto: { randomUUID: () => String(calls.decoded + 1) },
    createImageBitmap: async () => { calls.decoded++; return { width: 4000, height: 2000, close() { calls.closed++; } }; },
    document: { createElement: () => ({ getContext: () => contextFailure ? null : { drawImage() {} }, toBlob(callback) { calls.sizes.push([this.width, this.height]); callback(encodeFailure ? null : new Blob(['jpeg'])); } }) },
  });
  return { ...exports, calls, failure };
}
const photo = { type: 'image/jpeg', size: 1024 };

test('invalid photos reject the entire batch before decoding or uploading', async () => {
  const api = setup();
  for (const invalid of [{ type: 'image/svg+xml', size: 10 }, { type: 'image/heic', size: 10 }, { type: 'image/png', size: 0 }, { type: 'image/png', size: 10 * 1024 * 1024 + 1 }]) {
    assert.ok(api.photoFileError(invalid));
    await assert.rejects(api.uploadListingPhotos('user', [photo, invalid]));
  }
  assert.equal(api.photoFileError({ type: 'image/png', size: 10 * 1024 * 1024 }), null);
  assert.equal(api.calls.decoded, 0); assert.deepEqual(api.calls.uploads, []);
});

test('photos resize and upload sequentially in selection order, closing every bitmap', async () => {
  const api = setup();
  const urls = await api.uploadListingPhotos('user', [photo, photo]);
  assert.deepEqual([...urls], ['https://storage.test/user/1.jpg', 'https://storage.test/user/2.jpg']);
  assert.deepEqual(api.calls.sizes, [[1280, 640], [1280, 640]]);
  assert.equal(api.calls.closed, 2); assert.deepEqual(api.calls.removed, []);
});

test('partial upload failure removes only successful objects from this batch and preserves the first error', async () => {
  const api = setup({ failAt: 2, cleanupFailure: true });
  await assert.rejects(api.uploadListingPhotos('user', [photo, photo, photo]), error => error === api.failure);
  assert.equal(api.calls.decoded, 2); assert.equal(api.calls.closed, 2);
  assert.deepEqual(api.calls.removed, ['user/1.jpg']);
});

test('encoding and canvas failures release the bitmap without uploading', async () => {
  for (const options of [{ encodeFailure: true }, { contextFailure: true }]) {
    const api = setup(options);
    await assert.rejects(api.uploadListingPhotos('user', [photo]));
    assert.equal(api.calls.closed, 1); assert.deepEqual(api.calls.uploads, []);
    assert.deepEqual(api.calls.removed, []);
  }
});
