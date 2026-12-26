import test from 'node:test';
import assert from 'node:assert/strict';
import { setStorage, addToLibrary, listLibrary, removeFromLibrary, recordScore, exportLibrary, importLibrary, isSaved, updateItem } from '../js/store/library.js';
import { generate } from '../js/gen/index.js';

function memStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}

test('save, score, export and import round-trip', () => {
  setStorage(memStorage());
  const a = generate('groove-licks', { seed: 1 });
  const b = generate('scale-runs', { seed: 2 });
  addToLibrary(a);
  addToLibrary(b);
  addToLibrary(a); // no duplicate
  assert.equal(listLibrary().length, 2);
  assert.ok(isSaved(a.id));

  assert.equal(recordScore(a.id, 70, 80), true);
  assert.equal(recordScore(a.id, 60, 80), false);
  assert.equal(recordScore(a.id, 85, 90), true);
  assert.equal(listLibrary().find((i) => i.id === a.id).best.score, 85);
  updateItem(a.id, { rating: 4 });

  const json = exportLibrary();
  setStorage(memStorage());
  assert.equal(listLibrary().length, 0);
  const res = importLibrary(json);
  assert.deepEqual(res, { added: 2, skipped: 0 });
  assert.equal(listLibrary().find((i) => i.id === a.id).rating, 4);
  assert.deepEqual(importLibrary(json), { added: 0, skipped: 2 });
  // broken items are rejected
  assert.equal(importLibrary({ items: [{ id: 'x', lick: { notes: [{ t: 0 }] } }] }).added, 0);

  removeFromLibrary(b.id);
  assert.equal(listLibrary().length, 1);
});
