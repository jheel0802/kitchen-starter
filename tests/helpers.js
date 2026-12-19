// Helpers for the tests. Nothing here is part of the app.
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

// Opens the app's real store. Making a new one on the same storage is like
// closing the app and opening it again.
export async function openApp(storage) {
  const { createStore } = await import('../src/store.js');
  return createStore(storage);
}

// Stands in for the browser's localStorage, which keeps data between visits.
export class FakeStorage {
  #data = new Map();
  getItem(key) { return this.#data.has(key) ? this.#data.get(key) : null; }
  setItem(key, value) { this.#data.set(key, String(value)); }
  removeItem(key) { this.#data.delete(key); }
}

// Stands in for window.confirm: answers every question the same way and keeps a list of them.
export function answer(yes) {
  const confirm = (question) => { confirm.questions.push(question); return yes; };
  confirm.questions = [];
  return confirm;
}

// Runs the app's real sw.js outside a browser, with a network that can be switched off.
const SITE = 'https://kitchen.example/';

class FakeCache {
  constructor(network) { this.network = network; this.files = new Map(); }
  url(request) { return typeof request === 'string' ? new URL(request, SITE).href : request.url; }
  async match(request) { return this.files.get(this.url(request))?.clone(); }
  async put(request, response) { this.files.set(this.url(request), response.clone()); }
  async addAll(requests) {
    const fetched = [];
    for (const r of requests) fetched.push([this.url(r), await this.network.fetch(this.url(r))]);
    for (const [url, response] of fetched) this.files.set(url, response);
  }
  async keys() { return [...this.files.keys()].map((url) => new Request(url)); }
}

class FakeCaches {
  constructor(network) { this.network = network; this.all = new Map(); }
  async open(name) {
    if (!this.all.has(name)) this.all.set(name, new FakeCache(this.network));
    return this.all.get(name);
  }
  async has(name) { return this.all.has(name); }
  async delete(name) { return this.all.delete(name); }
  async keys() { return [...this.all.keys()]; }
  async match(request) {
    for (const cache of this.all.values()) {
      const found = await cache.match(request);
      if (found) return found;
    }
    return undefined;
  }
}

export async function startServiceWorker() {
  const code = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const network = {
    online: true,
    async fetch(input) {
      if (!network.online) throw new TypeError('No connection');
      const url = typeof input === 'string' ? new URL(input, SITE).href : input.url;
      return new Response(`new version of ${url}`);
    },
  };
  const caches = new FakeCaches(network);
  const listeners = {};
  const worker = {
    caches,
    fetch: (input) => network.fetch(input),
    location: new URL(SITE),
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
    Request, Response, URL, Promise, console,
  };
  worker.self = worker;
  vm.runInNewContext(code, worker, { filename: 'sw.js' });

  async function run(type) {
    const waits = [];
    for (const fn of listeners[type] ?? []) fn({ waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  }

  return {
    network,
    caches,
    install: () => run('install'),
    activate: () => run('activate'),
    async open(path) {
      const request = new Request(new URL(path, SITE).href);
      let response;
      for (const fn of listeners.fetch ?? []) fn({ request, respondWith: (p) => { response = p; } });
      if (!response) throw new Error('The service worker did not answer.');
      return response;
    },
    async savedFiles() {
      const names = await caches.keys();
      const cache = await caches.open(names[0]);
      return (await cache.keys()).map((r) => r.url.slice(SITE.length));
    },
  };
}

// Stands in for Gemini: gives back the answers in order, and keeps every request it got.
export function fakeGemini(...answers) {
  const fetch = async (url, request) => {
    fetch.requests.push({ url, headers: request.headers, body: JSON.parse(request.body) });
    const parts = answers.shift();
    if (!parts) throw new Error('Gemini was asked more often than the test expected.');
    return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts } }] }));
  };
  fetch.requests = [];
  return fetch;
}

// Settings with a key, or without one.
export async function openSettings(storage, key) {
  const { createSettings } = await import('../src/settings.js');
  const settings = createSettings(storage);
  if (key) settings.setKey(key);
  return settings;
}
