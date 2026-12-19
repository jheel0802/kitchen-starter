// Connects the page to the store. The rules live in store.js and collection.js.
import { createStore } from './store.js';
import { showItemList } from './item-list.js';

const store = createStore(window.localStorage);
const $ = (id) => document.getElementById(id);

// ---- Tabs ----
let currentTab = 'recipes';
const tabButtons = document.querySelectorAll('[data-tab]');

function showTab(name) {
  currentTab = name;
  for (const b of tabButtons) {
    if (b.dataset.tab === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  for (const panel of document.querySelectorAll('.tab')) panel.hidden = panel.id !== name;
}

for (const b of tabButtons) {
  b.addEventListener('click', () => {
    $('search').value = '';
    showSearch();
    showTab(b.dataset.tab);
  });
}

// ---- Recipes ----
const recipeForm = $('recipe-form');
const RECIPE_FIELDS = ['title', 'servings', 'ingredients', 'steps'];
let editingRecipe = null;

function showRecipeError(text) {
  $('recipe-error').textContent = text ?? '';
  $('recipe-error').hidden = !text;
}

function stopEditingRecipe() {
  editingRecipe = null;
  recipeForm.reset();
  $('recipe-save').textContent = 'Add recipe';
  $('recipe-cancel').hidden = true;
  showRecipeError('');
}

function editRecipe(recipe) {
  editingRecipe = recipe.id;
  for (const field of RECIPE_FIELDS) recipeForm.elements[field].value = recipe[field] ?? '';
  $('recipe-save').textContent = 'Save recipe';
  $('recipe-cancel').hidden = false;
  showRecipeError('');
  recipeForm.elements.title.focus();
}

function smallButton(label, onClick, className) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (className) b.className = className;
  b.addEventListener('click', onClick);
  return b;
}

function renderRecipes() {
  const all = store.recipes.list();
  $('recipe-list').replaceChildren(...all.map((recipe) => {
    const li = document.createElement('li');
    const text = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = recipe.title;
    text.append(title);
    if (recipe.servings) text.append(` · serves ${recipe.servings}`);
    for (const field of ['ingredients', 'steps']) {
      if (!recipe[field]) continue;
      const p = document.createElement('p');
      p.className = 'detail';
      p.textContent = recipe[field];
      text.append(p);
    }
    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.append(
      smallButton('Edit', () => editRecipe(recipe), 'secondary'),
      smallButton('Delete', () => {
        const result = store.recipes.remove(recipe.id, (question) => window.confirm(question));
        if (result.ok && editingRecipe === recipe.id) stopEditingRecipe();
        renderRecipes();
      }, 'danger'),
    );
    li.append(text, actions);
    return li;
  }));
  $('recipe-empty').hidden = all.length > 0;
}

recipeForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const recipe = Object.fromEntries(RECIPE_FIELDS.map((f) => [f, recipeForm.elements[f].value]));
  const result = editingRecipe ? store.recipes.update(editingRecipe, recipe) : store.recipes.add(recipe);
  if (!result.ok) {
    showRecipeError(result.error);
    return;
  }
  stopEditingRecipe();
  renderRecipes();
});

$('recipe-cancel').addEventListener('click', stopEditingRecipe);

// ---- Pantry and shopping list ----
const pantryList = showItemList($('pantry-list'), store.pantry, { listName: 'pantry list' });
showItemList($('shopping-list'), store.shopping, {
  listName: 'shopping list',
  extra: { label: 'Bought', run: (item) => store.moveToPantry(item.id, (question) => window.confirm(question)) },
  onChange: () => pantryList.render(),
});

// ---- Copy list ----
function showCopyMessage(text, isError = false) {
  const box = $('copy-message');
  box.textContent = text;
  box.className = isError ? 'error' : 'muted';
  box.hidden = !text;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers: copy from a hidden text box instead.
    const box = document.createElement('textarea');
    box.value = text;
    box.style.position = 'fixed';
    box.style.opacity = '0';
    document.body.append(box);
    box.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { copied = false; }
    box.remove();
    return copied;
  }
}

$('copy-list').addEventListener('click', async () => {
  const result = store.shoppingListText();
  if (!result.ok) return showCopyMessage(result.error, true);
  if (await copyText(result.text)) showCopyMessage('Copied');
  else showCopyMessage("Couldn't copy the list. Try again.", true);
});

// ---- Search ----
// While the box has words in it, the results take the place of the tabs.
function itemText(item) {
  return item.quantity ? `${item.name}, ${item.quantity}` : item.name;
}

function showSearch(pressedEnter = false) {
  const words = $('search').value;
  const searching = pressedEnter || words.trim() !== '';
  $('search-results').hidden = !searching;
  if (!searching) {
    showTab(currentTab);
    return;
  }
  for (const panel of document.querySelectorAll('.tab')) panel.hidden = true;

  const found = store.search(words);
  const groups = [
    { heading: 'Recipes', tab: 'recipes', entries: found.recipes, text: (r) => r.title },
    { heading: 'Pantry', tab: 'pantry', entries: found.pantry, text: itemText },
    { heading: 'Shopping list', tab: 'shopping', entries: found.shopping, text: itemText },
  ].filter((g) => g.entries.length);

  $('search-groups').replaceChildren(...groups.map((group) => {
    const wrap = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = group.heading;
    const ul = document.createElement('ul');
    ul.className = 'list';
    for (const entry of group.entries) {
      const li = document.createElement('li');
      li.append(smallButton(group.text(entry), () => {
        $('search').value = '';
        showSearch();
        showTab(group.tab);
        if (group.tab === 'recipes') editRecipe(entry);
      }, 'link'));
      ul.append(li);
    }
    wrap.append(h, ul);
    return wrap;
  }));
  $('search-empty').textContent = found.message;
  $('search-empty').hidden = !found.message;
}

$('search').addEventListener('input', () => showSearch());
$('search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  showSearch(true);
});

renderRecipes();

// ---- Works offline ----
// The service worker keeps a copy of the app's files, so it opens with no connection.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
