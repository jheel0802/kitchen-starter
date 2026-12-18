// Tests for must-have 7 in requirements.md: the shopping list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData } from '../src/recipes.js';
import { addPantryItem } from '../src/pantry.js';
import { addShoppingItem, removeShoppingItem, tickOff, formatShopping } from '../src/shopping.js';

function ids() {
  let n = 0;
  return () => `s${++n}`;
}

test('an item added by hand shows on the shopping list', () => {
  const result = addShoppingItem(emptyData(), { name: 'milk', amount: '1', unit: 'l' }, ids());
  assert.equal(result.ok, true);
  assert.deepEqual(result.data.shopping, [{ id: 's1', name: 'milk', amount: 1, unit: 'l' }]);
  assert.equal(formatShopping(result.data.shopping[0]), '1 l');
});

test('ticking an item off takes it off the list and adds it to the pantry', () => {
  const makeId = ids();
  const start = addPantryItem(emptyData(), { name: 'milk', amount: '0.5', unit: 'l' }, makeId).data;
  const listed = addShoppingItem(start, { name: 'milk', amount: '1', unit: 'l' }, makeId);
  const result = tickOff(listed.data, listed.id, makeId);
  assert.equal(result.ok, true);
  assert.deepEqual(result.data.shopping, []);
  assert.equal(result.data.pantry.length, 1);
  assert.equal(result.data.pantry[0].amount, 1.5);
});

test('an item with no name is refused and nothing is saved', () => {
  const data = emptyData();
  const result = addShoppingItem(data, { name: '  ', amount: '1', unit: 'l' }, ids());
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('Add an item name.'));
  assert.equal(result.data, data);
});

test('the amount can be left empty; ticking it off then adds 1 to the pantry', () => {
  const listed = addShoppingItem(emptyData(), { name: 'eggs', amount: '', unit: '' }, ids());
  assert.equal(listed.ok, true);
  assert.equal(listed.data.shopping[0].amount, null);
  const result = tickOff(listed.data, listed.id, ids());
  assert.deepEqual(result.data.pantry.map(({ name, amount }) => ({ name, amount })), [{ name: 'eggs', amount: 1 }]);
});

test('an amount that is not a number above 0 is refused', () => {
  for (const amount of ['abc', '-1', '0']) {
    const result = addShoppingItem(emptyData(), { name: 'milk', amount, unit: 'l' }, ids());
    assert.equal(result.ok, false, `amount "${amount}" should be refused`);
  }
});

test('removing an item leaves the pantry alone', () => {
  const listed = addShoppingItem(emptyData(), { name: 'bread', amount: '1', unit: '' }, ids());
  const result = removeShoppingItem(listed.data, listed.id);
  assert.deepEqual(result.shopping, []);
  assert.deepEqual(result.pantry, []);
});
