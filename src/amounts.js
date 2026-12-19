// Amounts like "1 kg", "200 g", "1.5 L" or "6": reading them, and taking one away from another.
// This is the math the assistant needs. Gemini never does it.

// Each unit: what it measures, and how many of the smallest unit it is.
const UNITS = {};
function unit(measures, size, label, names) {
  for (const name of names) UNITS[name] = { measures, size, label };
}
unit('weight', 1, 'g', ['g', 'gram', 'grams']);
unit('weight', 1000, 'kg', ['kg', 'kilo', 'kilos', 'kilogram', 'kilograms']);
unit('volume', 1, 'mL', ['ml', 'millilitre', 'millilitres', 'milliliter', 'milliliters']);
unit('volume', 1000, 'L', ['l', 'litre', 'litres', 'liter', 'liters']);
unit('count', 1, '', ['', 'x', 'piece', 'pieces', 'pc', 'pcs']);

const oneOf = (word) => word.replace(/(es|s)$/, '');

// What a unit measures. A unit that names the item itself, like "6 eggs" for Eggs, is a count.
export function unitOf(text, itemName = '') {
  const word = String(text ?? '').trim().toLowerCase();
  if (word in UNITS) return UNITS[word];
  const item = String(itemName).trim().toLowerCase();
  if (item && oneOf(word) === oneOf(item)) return { measures: 'count', size: 1, label: String(text).trim() };
  return { measures: `other:${oneOf(word)}`, size: 1, label: String(text).trim() };
}

// "1 kg" -> { amount: 1, unit: 'kg' }. "6" -> { amount: 6, unit: '' }. "some" -> null.
export function readAmount(text) {
  const match = String(text ?? '').trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  return match ? { amount: Number(match[1].replace(',', '.')), unit: match[2].trim() } : null;
}

const round = (n) => String(Math.round(n * 100) / 100);

// Writes an amount (in the smallest unit) the way the pantry wrote it,
// except that under 1 kg becomes grams and under 1 L becomes millilitres.
export function writeAmount(smallest, pantryUnit) {
  let shown = pantryUnit;
  if (smallest === 0) return pantryUnit.label ? `0 ${pantryUnit.label}` : '0';
  if (pantryUnit.label === 'kg' && smallest < 1000) shown = UNITS.g;
  if (pantryUnit.label === 'L' && smallest < 1000) shown = UNITS.ml;
  const number = round(smallest / shown.size);
  return shown.label ? `${number} ${shown.label}` : number;
}
