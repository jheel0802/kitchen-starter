// requirements.md: 7. AI assistant
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FakeStorage, fakeGemini, openSettings } from './helpers.js';

const shown = (list) => list.list().map(({ name, quantity }) => (quantity ? `${name}, ${quantity}` : name));

test('Should work: "I made pancakes for 2" shows "Eggs: 6 → 4" and "Flour: 1 kg → 900 g" for approval, and the pantry changes only after Approve', async () => {
  const { createAssistant } = await import('../src/assistant.js');
  const storage = new FakeStorage();
  const store = await openApp(storage);
  store.recipes.add({ title: 'Pancakes', servings: '4', ingredients: '4 eggs, 200 g flour' });
  store.pantry.add({ name: 'Eggs', quantity: '6' });
  store.pantry.add({ name: 'Flour', quantity: '1 kg' });

  const gemini = fakeGemini(
    [{ functionCall: { name: 'get_recipe', args: { title: 'pancakes' } } }],
    [{ functionCall: { name: 'propose_pantry_use', args: {
      recipe_title: 'Pancakes',
      servings_cooked: 2,
      items: [{ name: 'eggs', amount: 4, unit: '' }, { name: 'flour', amount: 200, unit: 'g' }],
    } } }],
    [{ text: 'The changes are ready to check.' }],
  );
  const settings = await openSettings(storage, 'test-key');
  const assistant = createAssistant({ store, settings, fetch: gemini });

  const turn = await assistant.send('I made pancakes for 2');
  assert.equal(turn.error, undefined);
  assert.deepEqual(turn.proposal.changes.map((c) => `${c.name}: ${c.from} → ${c.to}`), ['Eggs: 6 → 4', 'Flour: 1 kg → 900 g']);
  assert.deepEqual(shown(store.pantry), ['Eggs, 6', 'Flour, 1 kg'], 'nothing changes before Approve');

  // The key goes to Gemini in a header, with the default model, and never in the address.
  const first = gemini.requests[0];
  assert.equal(first.headers['x-goog-api-key'], 'test-key');
  assert.match(first.url, /gemini-3\.5-flash-lite:generateContent$/);
  assert.doesNotMatch(first.url, /test-key/);

  assert.equal(assistant.approve(turn.proposal).ok, true);
  assert.deepEqual(shown(await openApp(storage).then((app) => app.pantry)), ['Eggs, 4', 'Flour, 900 g']);
});

test('Wrong input: with no key in Settings, the assistant says to add one, and nothing changes', async () => {
  const { createAssistant } = await import('../src/assistant.js');
  const storage = new FakeStorage();
  const store = await openApp(storage);
  store.pantry.add({ name: 'Eggs', quantity: '6' });
  const gemini = fakeGemini();
  const assistant = createAssistant({ store, settings: await openSettings(storage), fetch: gemini });

  const turn = await assistant.send('I made pancakes');
  assert.match(turn.error, /key/i);
  assert.match(turn.error, /Settings/);
  assert.equal(gemini.requests.length, 0, 'nothing is sent to Gemini');
  assert.deepEqual(shown(store.pantry), ['Eggs, 6']);
});
