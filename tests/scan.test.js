// requirements.md: 8. Scan pantry from a photo
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FakeStorage, fakeGemini, openSettings } from './helpers.js';

const shown = (list) => list.list().map(({ name, quantity }) => (quantity ? `${name}, ${quantity}` : name));
const photo = { mimeType: 'image/jpeg', data: 'U01BTExQSE9UTw==' };
const geminiSees = (items) => fakeGemini([{ text: JSON.stringify({ items }) }]);

test('Should work: with "Rice, 2 kg" in the pantry, a photo of milk and rice shows Milk as new and Rice as in the pantry, and Approve saves "Rice, 1 kg" and "Milk, 1 L"', async () => {
  const { createScanner, applyScan, pantryStatus, fitSize } = await import('../src/scan.js');
  const storage = new FakeStorage();
  const store = await openApp(storage);
  store.pantry.add({ name: 'Rice', quantity: '2 kg' });

  // The photo is made smaller before it is sent: longest side 1024 pixels.
  assert.deepEqual(fitSize(4032, 3024), { width: 1024, height: 768 });

  const gemini = geminiSees([{ name: 'Milk', amount: 1, unit: 'L' }, { name: 'rice', amount: 1, unit: 'kg' }]);
  const scanner = createScanner({ store, settings: await openSettings(storage, 'test-key'), fetch: gemini });
  const { rows, error } = await scanner.scan(photo);
  assert.equal(error, undefined);
  assert.deepEqual(rows.map((r) => `${r.name} ≈ ${r.quantity} (${pantryStatus(store, r.name)})`),
    ['Milk ≈ 1 L (new)', 'Rice ≈ 1 kg (in the pantry: 2 kg)']);
  assert.ok(rows.every((r) => r.estimate && r.include));
  assert.deepEqual(shown(store.pantry), ['Rice, 2 kg'], 'nothing changes before Approve');

  assert.equal(applyScan(store, rows).ok, true);
  assert.deepEqual(shown((await openApp(storage)).pantry), ['Rice, 1 kg', 'Milk, 1 L']);
  for (const key of ['kitchen.recipes', 'kitchen.pantry', 'kitchen.shopping']) {
    assert.doesNotMatch(storage.getItem(key) ?? '', /U01BTExQSE9UTw/, 'the photo is never saved');
  }
});

test('Wrong input: a photo with no food in it says so, and nothing changes', async () => {
  const { createScanner } = await import('../src/scan.js');
  const storage = new FakeStorage();
  const store = await openApp(storage);
  store.pantry.add({ name: 'Rice', quantity: '2 kg' });
  const scanner = createScanner({ store, settings: await openSettings(storage, 'test-key'), fetch: geminiSees([]) });

  const result = await scanner.scan(photo);
  assert.equal(result.rows, undefined);
  assert.match(result.error, /didn't see any food/i);
  assert.deepEqual(shown(store.pantry), ['Rice, 2 kg']);
});
