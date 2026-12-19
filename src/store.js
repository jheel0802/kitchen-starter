// All the app's data and rules. The screens in app.js only show what this returns.
// Everything is saved in the browser's own storage. Nothing leaves the device.
import { createCollection } from './collection.js';

// Servings can be empty. Otherwise it is a number above 0, like 4 or 1.5.
function checkServings({ servings }) {
  if (!servings) return null;
  const number = Number(servings.replace(',', '.'));
  return /^\d+([.,]\d+)?$/.test(servings) && number > 0 ? null : 'Servings must be a number above 0.';
}

const ITEM_MESSAGES = {
  empty: 'A name is needed.',
  duplicate: 'An item with that name already exists.',
  missing: 'That item is no longer on the list.',
};

export function createStore(storage) {
  const recipes = createCollection({
    storage,
    key: 'kitchen.recipes',
    nameField: 'title',
    fields: ['title', 'ingredients', 'steps', 'servings'],
    messages: {
      empty: 'A title is needed.',
      duplicate: 'A recipe with that title already exists.',
      missing: 'That recipe no longer exists.',
    },
    check: checkServings,
  });

  // The pantry and the shopping list are both lists of a name and a quantity, like "Rice, 2 kg".
  const itemList = (key) => createCollection({
    storage, key, nameField: 'name', fields: ['name', 'quantity'], messages: ITEM_MESSAGES,
  });
  const pantry = itemList('kitchen.pantry');
  const shopping = itemList('kitchen.shopping');

  // The Bought button: moves a shopping item to the pantry with its name and quantity.
  // If the pantry already has it with another quantity, ask first. Cancel changes nothing.
  function moveToPantry(id, confirm) {
    const item = shopping.get(id);
    if (!item) return { ok: false, error: ITEM_MESSAGES.missing };

    const existing = pantry.findByName(item.name);
    if (!existing) {
      const added = pantry.add({ name: item.name, quantity: item.quantity });
      if (!added.ok) return added;
    } else if (item.quantity && item.quantity !== existing.quantity) {
      if (existing.quantity) {
        const question = `${existing.name} is already in the pantry (${existing.quantity}). Change it to ${item.quantity}?`;
        if (!confirm(question)) return { ok: false, cancelled: true };
      }
      const updated = pantry.update(existing.id, { quantity: item.quantity });
      if (!updated.ok) return updated;
    }
    return shopping.take(id);
  }

  // One search for recipe titles and item names, ignoring capital letters.
  function search(text) {
    const words = String(text ?? '').trim().toLowerCase();
    const matches = (list, field) => (words
      ? list.list().filter((entry) => entry[field].toLowerCase().includes(words))
      : []);
    const found = {
      recipes: matches(recipes, 'title'),
      pantry: matches(pantry, 'name'),
      shopping: matches(shopping, 'name'),
    };
    const count = found.recipes.length + found.pantry.length + found.shopping.length;
    return { ...found, message: count ? '' : 'No results found' };
  }

  // The Copy list button: the shopping list as text, one line per item.
  function shoppingListText() {
    const items = shopping.list();
    if (!items.length) return { ok: false, error: 'The shopping list is empty.' };
    const lines = items.map((item) => (item.quantity ? `- ${item.name}, ${item.quantity}` : `- ${item.name}`));
    return { ok: true, text: ['Shopping list', ...lines].join('\n') };
  }

  return { recipes, pantry, shopping, moveToPantry, search, shoppingListText };
}
