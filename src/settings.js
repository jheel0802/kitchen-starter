// Settings: the Gemini key and model, kept in this browser's storage only.
// The key is never written to a file, and it is sent only to Gemini.
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const KEY = 'kitchen.settings.geminiKey';
const MODEL = 'kitchen.settings.geminiModel';

export function createSettings(storage) {
  const read = (name) => (storage.getItem(name) ?? '').trim();
  return {
    getKey: () => read(KEY),
    setKey: (key) => storage.setItem(KEY, String(key ?? '').trim()),
    removeKey: () => storage.removeItem(KEY),
    getModel: () => read(MODEL) || DEFAULT_MODEL,
    setModel(model) {
      const name = String(model ?? '').trim();
      if (name && name !== DEFAULT_MODEL) storage.setItem(MODEL, name);
      else storage.removeItem(MODEL);
    },
  };
}
