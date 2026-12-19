// The screen for a list of items with a name and a quantity: the pantry and the shopping list.
// The rules live in collection.js. This file only shows the list and the form.

// extra (optional): one more button on each item, like { label: 'Bought', run(item) }.
export function showItemList(section, list, { listName, extra, onChange = () => {} }) {
  section.innerHTML = `
    <form class="card" novalidate>
      <div class="fields">
        <label>Name <input name="name" autocomplete="off"></label>
        <label>Quantity <input name="quantity" autocomplete="off" placeholder="2 kg"></label>
      </div>
      <p class="error" role="alert" hidden></p>
      <div class="form-actions">
        <button type="submit">Add</button>
        <button type="button" class="secondary cancel" hidden>Cancel</button>
      </div>
    </form>
    <ul class="list"></ul>
    <p class="muted empty">Nothing on the ${listName} yet.</p>`;

  const form = section.querySelector('form');
  const error = section.querySelector('.error');
  const save = form.querySelector('button[type="submit"]');
  const cancel = form.querySelector('.cancel');
  const items = section.querySelector('.list');
  const empty = section.querySelector('.empty');
  let editing = null;

  function showError(text) {
    error.textContent = text ?? '';
    error.hidden = !text;
  }

  function stopEditing() {
    editing = null;
    form.reset();
    save.textContent = 'Add';
    cancel.hidden = true;
    showError('');
  }

  function startEditing(item) {
    editing = item.id;
    form.elements.name.value = item.name;
    form.elements.quantity.value = item.quantity ?? '';
    save.textContent = 'Save';
    cancel.hidden = false;
    showError('');
    form.elements.name.focus();
  }

  function button(label, onClick, className) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (className) b.className = className;
    b.addEventListener('click', onClick);
    return b;
  }

  function render() {
    const all = list.list();
    items.replaceChildren(...all.map((item) => {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = item.quantity ? `${item.name}, ${item.quantity}` : item.name;

      const actions = document.createElement('div');
      actions.className = 'actions';
      if (extra) {
        actions.append(button(extra.label, () => {
          const result = extra.run(item);
          if (!result.ok && !result.cancelled) showError(result.error);
          if (result.ok && editing === item.id) stopEditing();
          render();
          onChange();
        }));
      }
      actions.append(
        button('Edit', () => startEditing(item), 'secondary'),
        button('Delete', () => {
          const result = list.remove(item.id, (question) => window.confirm(question));
          if (result.ok && editing === item.id) stopEditing();
          render();
          onChange();
        }, 'danger'),
      );
      li.append(text, actions);
      return li;
    }));
    empty.hidden = all.length > 0;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const entry = { name: form.elements.name.value, quantity: form.elements.quantity.value };
    let result = editing ? list.update(editing, entry) : list.add(entry);

    // Already on the list: offer to change that item's quantity instead of adding it twice.
    if (!result.ok && result.existing) {
      const quantity = entry.quantity.trim();
      const { existing } = result;
      const now = existing.quantity ? ` (${existing.quantity})` : '';
      if (quantity && quantity !== existing.quantity
        && window.confirm(`${existing.name} is already on the ${listName}${now}. Change it to ${quantity}?`)) {
        result = list.update(existing.id, { quantity });
      }
    }
    if (!result.ok) {
      showError(result.error);
      return;
    }
    stopEditing();
    render();
    onChange();
  });

  cancel.addEventListener('click', stopEditing);
  render();
  return { render };
}
