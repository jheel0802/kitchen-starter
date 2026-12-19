// One list of things (recipes, pantry items or shopping items), saved in the browser.
// The three rules from requirements.md live here, so every list follows them:
// - no empty names (a name of only spaces counts as empty)
// - no two entries with the same name, ignoring capital letters
// - every delete asks first

// "Rice", " rice " and "RICE" are the same name.
export function sameName(a, b) {
  return String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
}

// storage: the browser's localStorage, or a stand-in for it in the tests.
// nameField: 'title' for recipes, 'name' for items.
// fields: every field an entry may have, including nameField.
// check (optional): more rules for one list, returning an error message or nothing.
export function createCollection({ storage, key, nameField, fields, messages, check = () => null }) {
  let entries = read();

  function read() {
    try {
      const saved = JSON.parse(storage.getItem(key) ?? '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function write() {
    storage.setItem(key, JSON.stringify(entries));
  }

  // Keeps only the known fields, as text without spaces at the ends.
  function tidy(input) {
    const out = {};
    for (const field of fields) {
      if (input?.[field] !== undefined && input[field] !== null) out[field] = String(input[field]).trim();
    }
    return out;
  }

  function taken(name, exceptId) {
    return entries.find((entry) => entry.id !== exceptId && sameName(entry[nameField], name));
  }

  function problem(entry, exceptId) {
    if (!entry[nameField]) return { error: messages.empty };
    const other = check(entry);
    if (other) return { error: other };
    const existing = taken(entry[nameField], exceptId);
    if (existing) return { error: messages.duplicate, existing: { ...existing } };
    return null;
  }

  const copy = (entry) => (entry ? { ...entry } : undefined);

  return {
    list: () => entries.map(copy),
    get: (id) => copy(entries.find((entry) => entry.id === id)),
    findByName: (name) => copy(taken(name)),

    add(input) {
      const entry = tidy(input);
      const bad = problem(entry);
      if (bad) return { ok: false, ...bad };
      const saved = { id: crypto.randomUUID(), ...entry };
      entries.push(saved);
      write();
      return { ok: true, item: copy(saved) };
    },

    update(id, changes) {
      const index = entries.findIndex((entry) => entry.id === id);
      if (index === -1) return { ok: false, error: messages.missing };
      const entry = { ...entries[index], ...tidy(changes), id };
      const bad = problem(entry, id);
      if (bad) return { ok: false, error: bad.error };
      entries[index] = entry;
      write();
      return { ok: true, item: copy(entry) };
    },

    // confirm: shows the question and returns true or false, like window.confirm.
    remove(id, confirm) {
      const entry = entries.find((e) => e.id === id);
      if (!entry) return { ok: false, error: messages.missing };
      if (!confirm(`Delete ${entry[nameField]}?`)) return { ok: false, cancelled: true };
      entries = entries.filter((e) => e.id !== id);
      write();
      return { ok: true };
    },

    // Takes an entry off the list without asking, because it moves somewhere else.
    take(id) {
      const entry = entries.find((e) => e.id === id);
      if (!entry) return { ok: false, error: messages.missing };
      entries = entries.filter((e) => e.id !== id);
      write();
      return { ok: true, item: copy(entry) };
    },
  };
}
