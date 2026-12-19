// requirements.md: 1. Recipes
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FakeStorage, answer } from './helpers.js';

test('Should work: add "Pancakes" with only a title, edit it to add steps, delete it after confirming, and each change holds after reopening', async () => {
  const storage = new FakeStorage();
  let app = await openApp(storage);
  const added = app.recipes.add({ title: 'Pancakes' });
  assert.equal(added.ok, true);
  app = await openApp(storage);
  assert.deepEqual(app.recipes.list().map((r) => r.title), ['Pancakes']);

  assert.equal(app.recipes.update(added.item.id, { steps: 'Mix, then fry.' }).ok, true);
  app = await openApp(storage);
  assert.equal(app.recipes.list()[0].steps, 'Mix, then fry.');

  const confirm = answer(true);
  assert.equal(app.recipes.remove(added.item.id, confirm).ok, true);
  assert.deepEqual(confirm.questions, ['Delete Pancakes?']);
  app = await openApp(storage);
  assert.deepEqual(app.recipes.list(), []);
});

test('Wrong input: a recipe with an empty title is refused, and the app says a title is needed', async () => {
  const app = await openApp(new FakeStorage());
  for (const title of ['', '   ']) {
    const result = app.recipes.add({ title, steps: 'Mix.' });
    assert.equal(result.ok, false);
    assert.match(result.error, /title is needed/i);
  }
  assert.deepEqual(app.recipes.list(), []);
});

test('Wrong input: servings of "lots", "0" or "-3" are refused with "Servings must be a number above 0.", and empty servings are fine', async () => {
  const app = await openApp(new FakeStorage());
  for (const servings of ['lots', '0', '-3']) {
    const result = app.recipes.add({ title: `Soup ${servings}`, servings });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'Servings must be a number above 0.');
  }
  assert.deepEqual(app.recipes.list(), []);
  assert.equal(app.recipes.add({ title: 'Soup', servings: '' }).ok, true);
});
