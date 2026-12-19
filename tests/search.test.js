// requirements.md: 4. Search
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FakeStorage } from './helpers.js';

test('Should work: searching "RICE" finds the recipe "Fried Rice" and the pantry item "Rice"', async () => {
  const app = await openApp(new FakeStorage());
  app.recipes.add({ title: 'Fried Rice' });
  app.recipes.add({ title: 'Pancakes' });
  app.pantry.add({ name: 'Rice', quantity: '2 kg' });
  app.pantry.add({ name: 'Salt' });

  const found = app.search('RICE');
  assert.deepEqual(found.recipes.map((r) => r.title), ['Fried Rice']);
  assert.deepEqual(found.pantry.map((i) => i.name), ['Rice']);
  assert.equal(found.message, '');
});

test('Wrong input: a search with no match, or an empty box, shows "No results found"', async () => {
  const app = await openApp(new FakeStorage());
  app.recipes.add({ title: 'Fried Rice' });
  app.shopping.add({ name: 'Milk' });
  for (const words of ['chocolate', '', '   ']) {
    const found = app.search(words);
    assert.equal(found.recipes.length + found.pantry.length + found.shopping.length, 0);
    assert.equal(found.message, 'No results found');
  }
});
