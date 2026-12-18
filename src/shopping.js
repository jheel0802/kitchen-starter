// Shopping list: things to buy. Ticking one off moves it into the pantry.
import { newId, formatNumber } from './recipes.js';
import { addPantryItem, parseAmount, round, sameItem } from './pantry.js';

// The amount is optional. Left empty, ticking the item off adds 1 to the pantry.
export function validateShoppingItem(input) {
  const errors = [];
  if (!String(input.name ?? '').trim()) errors.push('Add an item name.');
  const text = String(input.amount ?? '').trim();
  if (text) {
    const amount = parseAmount(text);
    if (!Number.isFinite(amount) || amount <= 0) errors.push('Amount must be a number above 0, or left empty.');
  }
  return errors;
}

function cleanItem(input) {
  const text = String(input.amount ?? '').trim();
  return {
    name: String(input.name).trim(),
    amount: text ? parseAmount(text) : null,
    unit: String(input.unit ?? '').trim(),
  };
}

export function addShoppingItem(data, input, makeId = newId) {
  const errors = validateShoppingItem(input);
  if (errors.length) return { ok: false, errors, data };
  const item = cleanItem(input);
  const shopping = data.shopping ?? [];
  const existing = shopping.find((entry) => sameItem(entry, item));
  if (existing) {
    const amount = existing.amount === null && item.amount === null
      ? null
      : round((existing.amount ?? 1) + (item.amount ?? 1));
    const next = shopping.map((entry) => (entry.id === existing.id ? { ...entry, amount } : entry));
    return { ok: true, id: existing.id, merged: true, data: { ...data, shopping: next } };
  }
  const id = makeId();
  return { ok: true, id, data: { ...data, shopping: [...shopping, { id, ...item }] } };
}

export function removeShoppingItem(data, id) {
  return { ...data, shopping: (data.shopping ?? []).filter((entry) => entry.id !== id) };
}

// Bought it: take it off the list and add it to the pantry.
export function tickOff(data, id, makeId = newId) {
  const item = (data.shopping ?? []).find((entry) => entry.id === id);
  if (!item) return { ok: false, errors: ['That item is no longer on the list.'], data };
  const added = addPantryItem(removeShoppingItem(data, id), {
    name: item.name, amount: item.amount ?? 1, unit: item.unit,
  }, makeId);
  if (!added.ok) return { ok: false, errors: added.errors, data };
  return { ok: true, data: added.data };
}

export function formatShopping(item) {
  if (item.amount === null) return item.unit;
  return `${formatNumber(item.amount)}${item.unit ? ` ${item.unit}` : ''}`;
}
