// requirements.md: 5. Copy list
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FakeStorage } from './helpers.js';

test('Should work: with Milk and Salt listed, Copy list gives "Shopping list", then one line per item', async () => {
  const app = await openApp(new FakeStorage());
  app.shopping.add({ name: 'Milk', quantity: '1 L' });
  app.shopping.add({ name: 'Salt' });
  const result = app.shoppingListText();
  assert.equal(result.ok, true);
  assert.equal(result.text, 'Shopping list\n- Milk, 1 L\n- Salt');
  assert.equal(app.shopping.list().length, 2, 'copying does not change the list');
});

test('Wrong input: Copy list on an empty list copies nothing, and the app says the list is empty', async () => {
  const app = await openApp(new FakeStorage());
  const result = app.shoppingListText();
  assert.equal(result.ok, false);
  assert.equal(result.text, undefined);
  assert.match(result.error, /list is empty/i);
});
