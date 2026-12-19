// requirements.md: 6. Works offline
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, readdir } from 'node:fs/promises';
import { openApp, FakeStorage, startServiceWorker } from './helpers.js';

test('Should work: after one visit online, the app opens offline, and a recipe added offline is still there when it is reopened offline', async () => {
  const sw = await startServiceWorker();
  await sw.install();
  await sw.activate();

  // Every file the app needs is saved, and every saved file exists.
  const saved = await sw.savedFiles();
  const scripts = (await readdir(new URL('../src/', import.meta.url))).map((f) => `src/${f}`);
  for (const file of ['', 'index.html', 'styles.css', 'manifest.webmanifest', ...scripts]) {
    assert.ok(saved.includes(file), `${file || 'the start page'} should be saved for offline use`);
  }
  for (const file of saved) await access(new URL(`../${file || 'index.html'}`, import.meta.url));

  sw.network.online = false;
  assert.equal((await sw.open('./')).ok, true);

  const storage = new FakeStorage();
  let app = await openApp(storage);
  assert.equal(app.recipes.add({ title: 'Offline Soup' }).ok, true);
  app = await openApp(storage);
  assert.equal((await sw.open('./index.html')).ok, true);
  assert.deepEqual(app.recipes.list().map((r) => r.title), ['Offline Soup']);
});

test('Wrong input: opening the app offline after a new version is published keeps the old version working, with no data lost', async () => {
  const sw = await startServiceWorker();
  const old = await sw.caches.open('kitchen-old');
  await old.put('./', new Response('old version'));
  await old.put('./index.html', new Response('old version'));
  const storage = new FakeStorage();
  (await openApp(storage)).recipes.add({ title: 'Pancakes' });

  sw.network.online = false;
  await sw.install().catch(() => {});
  assert.equal(await (await sw.open('./index.html')).text(), 'old version');
  assert.equal(await sw.caches.has('kitchen-old'), true, 'the old version stays while offline');
  assert.deepEqual((await openApp(storage)).recipes.list().map((r) => r.title), ['Pancakes']);

  // Back online, the new version installs and the data is still there.
  sw.network.online = true;
  await sw.install();
  await sw.activate();
  assert.equal(await sw.caches.has('kitchen-old'), false);
  assert.match(await (await sw.open('./index.html')).text(), /new version/);
  assert.deepEqual((await openApp(storage)).recipes.list().map((r) => r.title), ['Pancakes']);
});
