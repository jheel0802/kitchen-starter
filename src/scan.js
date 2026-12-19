// Scan pantry: Gemini lists the food in a photo, and I approve every item on screen.
// The photo is made smaller in the browser, sent once to Gemini, and then let go.
// It is never saved: not in the app's storage and not in the offline copy.
import { askGemini, answerText } from './gemini.js';
import { sameName } from './collection.js';

export const LONGEST_SIDE = 1024; // pixels
export const SCAN_TIME_LIMIT = 90000; // milliseconds; a full shelf takes Gemini longer than a chat message
const MOST_ITEMS = 60;

// The new size of a photo: longest side at most LONGEST_SIDE, same shape, never bigger.
export function fitSize(width, height, longest = LONGEST_SIDE) {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// Browser only: turns the picked photo into a small JPEG, kept in memory only.
export async function shrinkPhoto(file) {
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode(); // the browser turns the photo the right way up
    const { width, height } = fitSize(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(image, 0, 0, width, height);
    const jpeg = canvas.toDataURL('image/jpeg', 0.8);
    return { mimeType: 'image/jpeg', data: jpeg.slice(jpeg.indexOf(',') + 1) };
  } finally {
    URL.revokeObjectURL(address);
  }
}

const INSTRUCTIONS = `You list the food in a photo of a kitchen shelf, cupboard or fridge.
- Give each kind of food once, with a short plain name like "Milk", "Eggs" or "Rice".
- Give your best estimate of the amount as a number, and the unit: "g", "kg", "mL", "L", or "" for a count like 6 eggs. If you can't tell at all, use null.
- If a food is the same as one of the pantry names given, use that pantry name exactly.
- Leave out things that are not food. If there is no food, give an empty list.`;

const ANSWER_SHAPE = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          amount: { type: 'number', nullable: true },
          unit: { type: 'string' },
        },
        required: ['name', 'amount', 'unit'],
      },
    },
  },
  required: ['items'],
};

function quantity(amount, unit) {
  const n = amount === null || amount === '' ? NaN : Number(amount);
  if (!(n > 0) || !Number.isFinite(n)) return '';
  const number = String(Math.round(n * 100) / 100);
  const u = String(unit ?? '').trim();
  return u ? `${number} ${u}` : number;
}

// For the approval screen: is this name new, or already in the pantry?
export function pantryStatus(store, name) {
  const existing = String(name ?? '').trim() ? store.pantry.findByName(name) : undefined;
  if (!existing) return 'new';
  return existing.quantity ? `in the pantry: ${existing.quantity}` : 'in the pantry';
}

// fetch is passed in, so the tests can stand in for Gemini.
export function createScanner({ store, settings, fetch = (...args) => globalThis.fetch(...args), timeLimit = SCAN_TIME_LIMIT }) {
  // photo: { mimeType, data } from shrinkPhoto. Gives back { rows } for the approval screen, or { error }.
  async function scan(photo) {
    if (!photo?.data) return { error: 'Pick a photo first.' };
    const key = settings.getKey();
    if (!key) return { error: 'Scanning needs a Gemini key. Add one in Settings.' };

    const names = store.pantry.list().map((item) => item.name);
    const timer = new AbortController();
    const stop = setTimeout(() => timer.abort(), timeLimit);
    try {
      const answer = await askGemini({
        fetch,
        key,
        model: settings.getModel(),
        signal: timer.signal,
        body: {
          systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
          contents: [{
            role: 'user',
            parts: [
              { inlineData: { mimeType: photo.mimeType, data: photo.data } },
              { text: `List the food in this photo. Pantry names: ${names.length ? names.join(', ') : 'none yet'}` },
            ],
          }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: ANSWER_SHAPE },
        },
      });
      if (answer.error) return { error: answer.error };

      let items;
      try {
        items = JSON.parse(answerText(answer.content).replace(/^```(json)?|```$/g, '')).items;
      } catch {
        items = null;
      }
      if (!Array.isArray(items)) return { error: "Gemini's answer couldn't be read. Nothing was changed. Try again." };

      const rows = [];
      for (const item of items) {
        const name = String(item?.name ?? '').trim();
        if (!name || rows.some((row) => sameName(row.name, name)) || rows.length >= MOST_ITEMS) continue;
        const existing = store.pantry.findByName(name);
        rows.push({ name: existing?.name ?? name, quantity: quantity(item.amount, item.unit), estimate: true, include: true });
      }
      if (!rows.length) return { error: "Gemini didn't see any food in the photo. Nothing was changed." };
      return { rows };
    } catch {
      return { error: 'Something went wrong talking to Gemini. Nothing was changed. Try again.' };
    } finally {
      clearTimeout(stop);
    }
  }

  return { scan };
}

// Saves the ticked rows after I tap Approve. Every row is checked first, so one bad row saves nothing.
// A new name is added. A name already in the pantry gets the scanned quantity.
export function applyScan(store, rows) {
  const ticked = (rows ?? []).filter((row) => row.include);
  if (!ticked.length) return { ok: false, error: 'Nothing is ticked. Tick what to save, or tap Cancel.' };

  const steps = [];
  const seen = [];
  for (const row of ticked) {
    const name = String(row.name ?? '').trim();
    const amount = String(row.quantity ?? '').trim();
    if (!name) return { ok: false, error: 'Every ticked item needs a name. Nothing was saved.' };
    if (seen.some((other) => sameName(other, name))) {
      return { ok: false, error: `Two ticked items are called "${name}". Rename or untick one. Nothing was saved.` };
    }
    seen.push(name);
    const existing = store.pantry.findByName(name);
    if (!existing) steps.push(() => store.pantry.add({ name, quantity: amount }));
    else if (amount && amount !== existing.quantity) steps.push(() => store.pantry.update(existing.id, { quantity: amount }));
  }
  for (const step of steps) {
    const result = step();
    if (!result.ok) return result;
  }
  return { ok: true };
}
