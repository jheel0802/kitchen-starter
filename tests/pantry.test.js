// requirements.md: 2. Pantry list
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FakeStorage, answer } from './helpers.js';

const shown = (list) => list.list().map(({ name, quantity }) => (quantity ? `${name}, ${quantity}` : name));

test('Should work: add "Rice, 2 kg", edit it to "Rice, 1 kg", add "Salt" with no quantity, then delete it', async () => {
  const storage = new FakeStorage();
  let app = await openApp(storage);
  const rice = app.pantry.add({ name: 'Rice', quantity: '2 kg' });
  assert.equal(rice.ok, true);
  assert.equal(app.pantry.update(rice.item.id, { quantity: '1 kg' }).ok, true);
  const salt = app.pantry.add({ name: 'Salt', quantity: '' });
  assert.equal(salt.ok, true);
  app = await openApp(storage);
  assert.deepEqual(shown(app.pantry), ['Rice, 1 kg', 'Salt']);

  const confirm = answer(true);
  assert.equal(app.pantry.remove(salt.item.id, confirm).ok, true);
  assert.deepEqual(confirm.questions, ['Delete Salt?']);
  app = await openApp(storage);
  assert.deepEqual(shown(app.pantry), ['Rice, 1 kg']);
});

test('Wrong input: adding "rice" while "Rice" is listed adds no second Rice, and gives back Rice so the app can offer to update its quantity', async () => {
  const app = await openApp(new FakeStorage());
  app.pantry.add({ name: 'Rice', quantity: '2 kg' });
  const result = app.pantry.add({ name: 'rice', quantity: '1 kg' });
  assert.equal(result.ok, false);
  assert.equal(result.existing.name, 'Rice');
  assert.deepEqual(shown(app.pantry), ['Rice, 2 kg']);

  assert.equal(app.pantry.update(result.existing.id, { quantity: '1 kg' }).ok, true);
  assert.deepEqual(shown(app.pantry), ['Rice, 1 kg']);
});
