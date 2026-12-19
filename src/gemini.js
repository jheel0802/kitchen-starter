// Talking to Google Gemini. Used by the assistant and by Scan pantry.
// The key goes in a request header, never in the web address.
export const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';

// fetch is passed in, so the tests can stand in for Gemini.
export async function askGemini({ fetch, key, model, body, signal }) {
  let response;
  try {
    response = await fetch(`${GEMINI_URL}${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) return { error: 'Gemini took too long to answer. Nothing was changed. Try again.' };
    return { error: 'Gemini needs an internet connection. The rest of the app works offline.' };
  }

  let data = null;
  try { data = await response.json(); } catch { data = null; }
  if (!response.ok) return { error: explain(response.status, model, String(data?.error?.message ?? '')) };

  const content = data?.candidates?.[0]?.content;
  if (!content?.parts?.length) return { error: 'Gemini gave no answer. Try again.' };
  return { content };
}

function explain(status, model, reason) {
  if (status === 401 || status === 403 || /api.?key/i.test(reason)) return "Gemini didn't accept the key. Check it in Settings.";
  if (status === 404) return `Gemini doesn't have a model called "${model}". Check the model in Settings.`;
  if (status === 429) return "Gemini is busy, or you've used today's free limit. Try again in a minute.";
  return `Gemini couldn't answer (error ${status}). Try again.`;
}

// The text parts of an answer, without Gemini's own thinking.
export function answerText(content) {
  return (content?.parts ?? []).filter((part) => part.text && !part.thought).map((part) => part.text).join('').trim();
}
