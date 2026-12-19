// Connects the page to the store. The rules live in store.js and collection.js.
import { createStore } from './store.js';
import { showItemList } from './item-list.js';
import { createSettings, DEFAULT_MODEL } from './settings.js';
import { createAssistant } from './assistant.js';
import { createScanner, shrinkPhoto, applyScan, pantryStatus } from './scan.js';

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

// ---- Settings: the Gemini key and model, kept in this browser only ----
const settings = createSettings(window.localStorage);
const settingsForm = $('settings-form');

function showSettings(message = '') {
  settingsForm.elements.key.value = '';
  settingsForm.elements.key.placeholder = settings.getKey() ? 'A key is saved' : 'Paste your key';
  settingsForm.elements.model.value = settings.getModel();
  settingsForm.elements.model.placeholder = DEFAULT_MODEL;
  $('remove-key').hidden = !settings.getKey();
  $('settings-message').textContent = message;
  $('settings-message').hidden = !message;
}

settingsForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const key = settingsForm.elements.key.value.trim();
  if (key) settings.setKey(key);
  settings.setModel(settingsForm.elements.model.value);
  showSettings('Saved in this browser.');
});

$('remove-key').addEventListener('click', () => {
  if (!window.confirm('Remove the Gemini key from this browser?')) return;
  settings.removeKey();
  showSettings('Key removed.');
});

showSettings();

// ---- Assistant ----
const assistant = createAssistant({ store, settings });
const chatForm = $('chat-form');
let proposal = null;

function showChatError(text) {
  $('chat-error').textContent = text ?? '';
  $('chat-error').hidden = !text;
}

function say(who, text) {
  const li = document.createElement('li');
  li.className = who;
  li.textContent = text;
  $('chat').append(li);
  li.scrollIntoView({ block: 'nearest' });
  return li;
}

function showApproval(next) {
  proposal = next?.changes?.length ? next : null;
  $('approval').hidden = !proposal;
  $('chat-send').disabled = Boolean(proposal);
  $('approval-list').replaceChildren(...(proposal?.changes ?? []).map((change) => {
    const li = document.createElement('li');
    li.textContent = `${change.name}: ${change.from} → ${change.to}`;
    return li;
  }));
}

chatForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (proposal) return; // approve or cancel first
  const message = chatForm.elements.message.value.trim();
  showChatError('');
  if (!message) return showChatError('Type what you cooked first.');
  say('me', message);
  chatForm.elements.message.value = '';
  $('chat-send').disabled = true;
  const thinking = say('info', 'Thinking…');
  const turn = await assistant.send(message);
  thinking.remove();
  $('chat-send').disabled = false;
  if (turn.error) return showChatError(turn.error);
  if (turn.reply) say('gemini', turn.reply);
  showApproval(turn.proposal);
});

$('approve').addEventListener('click', () => {
  const result = assistant.approve(proposal);
  showApproval(null);
  pantryList.render();
  if (!result.ok) return showChatError(result.error);
  say('info', 'Pantry updated.');
});

$('cancel-approval').addEventListener('click', () => {
  assistant.cancel(proposal);
  showApproval(null);
  say('info', 'Cancelled. Nothing was changed.');
});

$('new-chat').addEventListener('click', () => {
  assistant.newChat();
  showApproval(null);
  showChatError('');
  $('chat').replaceChildren();
});

// ---- Scan pantry ----
const scanner = createScanner({ store, settings });
let scanRows = null;

function showScanText(id, text) {
  $(id).textContent = text ?? '';
  $(id).hidden = !text;
}

function scanRow(row, number) {
  const li = document.createElement('li');
  const tick = document.createElement('label');
  tick.className = 'tick';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = row.include;
  box.setAttribute('aria-label', `Include item ${number}`);
  tick.append(box);

  const fields = document.createElement('div');
  fields.className = 'fields';
  const name = document.createElement('input');
  name.value = row.name;
  name.setAttribute('aria-label', `Name of item ${number}`);
  const amount = document.createElement('input');
  amount.value = row.quantity;
  amount.placeholder = '2 kg';
  amount.setAttribute('aria-label', `Quantity of item ${number}`);
  fields.append(name, amount);

  const note = document.createElement('p');
  note.className = 'note';
  const guess = row.quantity;
  const refresh = () => {
    const amountText = row.quantity === guess ? (guess ? `≈ ${guess} (estimate)` : 'amount unknown') : 'your amount';
    note.textContent = `${amountText} · ${pantryStatus(store, row.name)}`;
    li.classList.toggle('off', !row.include);
    showScanText('scan-approval-error', '');
  };
  box.addEventListener('change', () => { row.include = box.checked; refresh(); });
  name.addEventListener('input', () => { row.name = name.value; refresh(); });
  amount.addEventListener('input', () => { row.quantity = amount.value; refresh(); });
  refresh();
  li.append(tick, fields, note);
  return li;
}

function showScanApproval(rows) {
  scanRows = rows;
  $('scan-approval').hidden = !rows;
  $('scan-button').disabled = Boolean(rows);
  showScanText('scan-approval-error', '');
  $('scan-list').replaceChildren(...(rows ?? []).map((row, i) => scanRow(row, i + 1)));
}

$('scan-button').addEventListener('click', () => {
  showScanText('scan-error', '');
  showScanText('scan-status', '');
  $('scan-file').click();
});

$('scan-file').addEventListener('change', async () => {
  const file = $('scan-file').files?.[0];
  $('scan-file').value = ''; // lets go of the photo
  if (!file) return;
  $('scan-button').disabled = true;
  showScanText('scan-status', 'Looking at the photo…');
  let result;
  try {
    result = await scanner.scan(await shrinkPhoto(file));
  } catch {
    result = { error: "That photo couldn't be opened. Try another one." };
  }
  showScanText('scan-status', '');
  $('scan-button').disabled = false;
  if (result.error) return showScanText('scan-error', result.error);
  showScanApproval(result.rows);
});

$('scan-approve').addEventListener('click', () => {
  const result = applyScan(store, scanRows);
  if (!result.ok) return showScanText('scan-approval-error', result.error); // stays open to fix
  showScanApproval(null);
  pantryList.render();
  showScanText('scan-status', 'Pantry updated.');
});

$('scan-cancel').addEventListener('click', () => {
  showScanApproval(null);
  showScanText('scan-status', 'Cancelled. Nothing was changed.');
});

// ---- Works offline ----
// The service worker keeps a copy of the app's files, so it opens with no connection.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
