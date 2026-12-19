// The AI assistant: I say what I cooked, Gemini reads the recipe and asks questions,
// and the app does all the math. Nothing is saved until I approve the changes on screen.
import { askGemini, answerText } from './gemini.js';
import { readAmount, unitOf, writeAmount } from './amounts.js';

export const CHAT_TIME_LIMIT = 45000; // milliseconds for one message, tool calls included
const MAX_TOOL_ROUNDS = 6;

const INSTRUCTIONS = `You help keep a kitchen pantry up to date after someone cooks.
- Use get_recipe to read the recipe they name.
- If they did not say how many servings they cooked, ask them. Never guess.
- Then call propose_pantry_use with each ingredient: its pantry name, the amount as a number exactly as the recipe gives it, and the unit ("g", "kg", "mL", "L", or "" for a count like 2 eggs). Pass recipe_title and servings_cooked, and the app scales the amounts. Never do the math yourself.
- If an amount is unknown, send amount null. When the app sends back problems, ask a short question about each one, then call propose_pantry_use again with the answers.
- If there is no such recipe, say so and change nothing.
- The app shows the changes for the person to approve. Never say the pantry was updated. Say the changes are ready to check.
- Keep replies short and plain.`;

const TOOLS = [{
  functionDeclarations: [
    {
      name: 'get_recipe',
      description: "Gives a recipe's title, servings and ingredients, or says there is no recipe with that title and lists the titles there are.",
      parameters: {
        type: 'object',
        properties: { title: { type: 'string', description: 'The recipe title, in any case.' } },
        required: ['title'],
      },
    },
    {
      name: 'propose_pantry_use',
      description: 'The app matches each ingredient to the pantry, scales by servings, takes the amounts away, and shows the changes for approval. Gives back the changes, or the problems it could not work out.',
      parameters: {
        type: 'object',
        properties: {
          recipe_title: { type: 'string' },
          servings_cooked: { type: 'number' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                amount: { type: 'number', nullable: true, description: 'null if unknown.' },
                unit: { type: 'string', description: 'g, kg, mL, L, or empty for a count.' },
              },
              required: ['name', 'amount', 'unit'],
            },
          },
        },
        required: ['items'],
      },
    },
  ],
}];

// The math. Gives back { changes: [{ id, name, from, to }], problems: [{ name, reason }] }.
// Changes are only offered when there are no problems, so nothing is half done.
export function planPantryUse(store, { items, recipe_title: title, servings_cooked: cooked } = {}) {
  const problems = [];
  const problem = (name, reason) => problems.push({ name, reason });
  if (!Array.isArray(items) || !items.length) return { changes: [], problems: [{ name: 'items', reason: 'No ingredients were given.' }] };

  let scale = 1;
  if (cooked !== undefined && cooked !== null) {
    const recipe = title ? store.recipes.findByName(title) : undefined;
    const serves = Number(String(recipe?.servings ?? '').replace(',', '.'));
    if (!(Number(cooked) > 0)) problem('servings', 'Servings cooked must be a number above 0.');
    else if (!recipe) problem('servings', `There is no recipe titled "${title ?? ''}".`);
    else if (!(serves > 0)) problem('servings', 'The recipe has no servings number. Ask how much of each ingredient was used.');
    else scale = Number(cooked) / serves;
  }

  const used = new Map(); // pantry item id -> what is taken away
  for (const entry of items) {
    const name = String(entry?.name ?? '').trim();
    if (!name) { problem('(no name)', 'An ingredient has no name.'); continue; }
    const inPantry = store.pantry.findByName(name);
    if (!inPantry) { problem(name, 'Not in the pantry.'); continue; }
    const amount = entry.amount === null || entry.amount === '' ? NaN : Number(entry.amount);
    if (!(amount > 0)) { problem(name, 'No amount. Ask how much was used.'); continue; }
    const have = readAmount(inPantry.quantity);
    if (!have) {
      problem(name, inPantry.quantity
        ? `The pantry has "${inPantry.quantity}", which is not a number the app can take from.`
        : 'The pantry has no quantity for this item.');
      continue;
    }

    const pantryUnit = unitOf(have.unit, inPantry.name);
    const usedUnit = unitOf(entry.unit, inPantry.name);
    if (pantryUnit.measures !== usedUnit.measures) {
      problem(name, `The pantry has ${inPantry.quantity}, which can't be compared with ${entry.unit || 'a count'}.`);
      continue;
    }
    const row = used.get(inPantry.id) ?? { item: inPantry, pantryUnit, have: have.amount * pantryUnit.size, take: 0 };
    row.take += amount * usedUnit.size * scale;
    used.set(inPantry.id, row);
  }

  const changes = [];
  for (const { item, pantryUnit, have, take } of used.values()) {
    if (take - have > 1e-9) { problem(item.name, `Only ${item.quantity} in the pantry.`); continue; }
    changes.push({ id: item.id, name: item.name, from: item.quantity, to: writeAmount(Math.max(0, have - take), pantryUnit) });
  }
  return problems.length ? { changes: [], problems } : { changes, problems };
}

// fetch is passed in, so the tests can stand in for Gemini.
export function createAssistant({ store, settings, fetch = (...args) => globalThis.fetch(...args), timeLimit = CHAT_TIME_LIMIT }) {
  let conversation = []; // what has been said so far, in Gemini's format
  let note = ''; // what happened on the approval screen, told to Gemini with the next message

  function getRecipe({ title } = {}) {
    const recipe = store.recipes.findByName(title ?? '');
    if (!recipe) return { found: false, titles: store.recipes.list().map((r) => r.title) };
    return { found: true, title: recipe.title, servings: recipe.servings ?? '', ingredients: recipe.ingredients ?? '' };
  }

  // Always ends with a reply or an error message, never a screen stuck on "Thinking".
  async function send(message) {
    const text = String(message ?? '').trim();
    if (!text) return { error: 'Type what you cooked first.' };
    const key = settings.getKey();
    if (!key) return { error: 'The assistant needs a Gemini key. Add one in Settings.' };

    const before = conversation;
    const timer = new AbortController();
    const stop = setTimeout(() => timer.abort(), timeLimit);
    try {
      conversation = [...conversation, { role: 'user', parts: [{ text: note ? `${note}\n${text}` : text }] }];
      let proposal = null;
      for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
        const answer = await askGemini({
          fetch,
          key,
          model: settings.getModel(),
          body: { systemInstruction: { parts: [{ text: INSTRUCTIONS }] }, contents: conversation, tools: TOOLS },
          signal: timer.signal,
        });
        if (answer.error) {
          conversation = before;
          return { error: answer.error };
        }
        conversation = [...conversation, answer.content];

        const calls = answer.content.parts.filter((part) => part.functionCall).map((part) => part.functionCall);
        if (!calls.length || round === MAX_TOOL_ROUNDS) {
          note = '';
          return { reply: answerText(answer.content), proposal };
        }

        const results = calls.map((call) => {
          let result;
          if (call.name === 'get_recipe') result = getRecipe(call.args);
          else if (call.name === 'propose_pantry_use') {
            const plan = planPantryUse(store, call.args);
            proposal = plan.problems.length ? null : { changes: plan.changes };
            result = plan.problems.length
              ? { ok: false, problems: plan.problems }
              : { ok: true, shown_for_approval: plan.changes.map((c) => `${c.name}: ${c.from} → ${c.to}`) };
          } else result = { error: `There is no tool called ${call.name}.` };
          return { functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response: result } };
        });
        conversation = [...conversation, { role: 'user', parts: results }];
      }
      return { error: 'Gemini gave no answer. Try again.' };
    } catch {
      conversation = before;
      return { error: 'Something went wrong talking to Gemini. Nothing was changed. Try again.' };
    } finally {
      clearTimeout(stop);
    }
  }

  return {
    send,
    // Saves the changes I approved.
    approve(proposal) {
      for (const change of proposal?.changes ?? []) {
        const result = store.pantry.update(change.id, { quantity: change.to });
        if (!result.ok) return result;
      }
      note = '(The person approved the last changes, and they were saved.)';
      return { ok: true };
    },
    cancel() {
      note = '(The person cancelled the last changes. Nothing was saved.)';
    },
    newChat() {
      conversation = [];
      note = '';
    },
  };
}
