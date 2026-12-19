// requirements.md: 3. Shopping list
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FakeStorage, answer } from './helpers.js';

const shown = (list) => list.list().map(({ name, quantity }) => (quantity ? `${name}, ${quantity}` : name));

test('Should work: add "Milk, 1 L" and tap Bought, and Milk leaves the shopping list and the pantry shows "Milk, 1 L"', async () => {
  const storage = new FakeStorage();
  let app = await openApp(storage);
  const milk = app.shopping.add({ name: 'Milk', quantity: '1 L' });
  assert.equal(milk.ok, true);
  assert.equal(app.moveToPantry(milk.item.id, answer(true)).ok, true);
  app = await openApp(storage);
  assert.deepEqual(shown(app.shopping), []);
  assert.deepEqual(shown(app.pantry), ['Milk, 1 L']);
});

test('Wrong input: Bought on "milk, 1 L" while the pantry has "Milk, 2 L" asks before changing it to 1 L, and Cancel changes nothing', async () => {
  const app = await openApp(new FakeStorage());
  app.pantry.add({ name: 'Milk', quantity: '2 L' });
  const milk = app.shopping.add({ name: 'milk', quantity: '1 L' }).item;

  const confirm = answer(false);
  const result = app.moveToPantry(milk.id, confirm);
  assert.equal(result.ok, false);
  assert.equal(confirm.questions.length, 1);
  assert.match(confirm.questions[0], /Milk.*2 L.*1 L/);
  assert.deepEqual(shown(app.shopping), ['milk, 1 L']);
  assert.deepEqual(shown(app.pantry), ['Milk, 2 L']);
});
