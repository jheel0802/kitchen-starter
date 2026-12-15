// Kitchen app: connects the page to the data functions in this folder.
import {
  emptyData, addRecipe, updateRecipe, deleteRecipe, parseIngredients, formatIngredient,
} from './recipes.js';
import { loadData, saveData } from './storage.js';
import { escapeHtml as h } from './html.js';

let data = loadData();
let openRecipeId = null;
let editingRecipeId = null;

const $ = (selector) => document.querySelector(selector);
const field = (form, name) => form.elements.namedItem(name);

function save(next) {
  data = next;
  saveData(data);
  render();
}

function showMessage(text, kind = 'info') {
  const box = $('#message');
  box.textContent = text;
  box.className = kind;
  box.hidden = !text;
}

// Sections

function showView(name) {
  for (const panel of document.querySelectorAll('[data-view-panel]')) {
    panel.hidden = panel.dataset.viewPanel !== name;
  }
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  showMessage('');
}

$('nav').addEventListener('click', (event) => {
  const button = event.target.closest('[data-view]');
  if (button) showView(button.dataset.view);
});

// Recipes

function visibleRecipes() {
  return data.recipes;
}

function renderRecipes() {
  const list = $('#recipe-list');
  const recipes = visibleRecipes();
  if (recipes.length === 0) {
    list.innerHTML = `<li class="empty">${data.recipes.length ? 'No matches.' : 'No recipes yet. Add your first one.'}</li>`;
  } else {
    list.innerHTML = recipes.map((recipe) => `
      <li>
        <button type="button" class="link" data-action="open-recipe" data-id="${h(recipe.id)}">${h(recipe.title)}</button>
        <span class="muted">${h(recipe.servings)} servings</span>
      </li>`).join('');
  }

  const recipe = data.recipes.find((entry) => entry.id === openRecipeId);
  const detail = $('#recipe-detail');
  detail.hidden = !recipe;
  if (!recipe) return;
  const ingredients = recipe.ingredients.map((ingredient) => `<li>${h(formatIngredient(ingredient))}</li>`).join('');
  detail.innerHTML = `
    <h3>${h(recipe.title)}</h3>
    <p class="muted">${h(recipe.servings)} servings</p>
    <ul>${ingredients || '<li class="muted">No ingredients yet</li>'}</ul>
    ${recipe.steps ? `<p class="steps">${h(recipe.steps)}</p>` : ''}
    <div class="form-actions">
      <button type="button" data-action="edit-recipe" data-id="${h(recipe.id)}">Edit</button>
      <button type="button" class="danger" data-action="delete-recipe" data-id="${h(recipe.id)}">Delete</button>
      <button type="button" class="secondary" data-action="close-recipe">Close</button>
    </div>`;
}

function openRecipeForm(recipe) {
  const form = $('#recipe-form');
  editingRecipeId = recipe?.id ?? null;
  openRecipeId = null;
  $('#recipe-form-title').textContent = recipe ? 'Edit recipe' : 'Add recipe';
  field(form, 'title').value = recipe?.title ?? '';
  field(form, 'servings').value = recipe?.servings ?? 2;
  field(form, 'ingredients').value = recipe ? recipe.ingredients.map(formatIngredient).join('\n') : '';
  field(form, 'steps').value = recipe?.steps ?? '';
  form.hidden = false;
  render();
  field(form, 'title').focus();
}

function closeRecipeForm() {
  const form = $('#recipe-form');
  form.hidden = true;
  form.reset();
  editingRecipeId = null;
}

$('#add-recipe').addEventListener('click', () => openRecipeForm(null));

$('#recipe-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const input = {
    title: field(form, 'title').value,
    servings: field(form, 'servings').value,
    ingredients: parseIngredients(field(form, 'ingredients').value),
    steps: field(form, 'steps').value,
  };
  const result = editingRecipeId ? updateRecipe(data, editingRecipeId, input) : addRecipe(data, input);
  if (!result.ok) {
    showMessage(result.errors.join(' '), 'error');
    return;
  }
  closeRecipeForm();
  openRecipeId = result.id;
  save(result.data);
  showMessage('Recipe saved.');
});

$('#view-recipes').addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id } = button.dataset;
  const recipe = data.recipes.find((entry) => entry.id === id);
  if (action === 'open-recipe') {
    closeRecipeForm();
    openRecipeId = id;
    render();
  } else if (action === 'close-recipe') {
    openRecipeId = null;
    render();
  } else if (action === 'edit-recipe' && recipe) {
    openRecipeForm(recipe);
  } else if (action === 'delete-recipe' && recipe) {
    if (!confirm(`Delete "${recipe.title}"? This can't be undone.`)) return;
    openRecipeId = null;
    save(deleteRecipe(data, id));
    showMessage('Recipe deleted.');
  } else if (action === 'cancel-recipe') {
    closeRecipeForm();
    render();
    showMessage('');
  }
});

function render() {
  renderRecipes();
}

render();
