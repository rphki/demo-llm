// Agentische Suche: Das Modell formuliert die Suchwörter und entscheidet, ob die Fundstellen reichen.
import { SEARCH_SAMPLING } from '../config.js';
import { t } from '../i18n/index.js';
import { buildContext, toMessages, toPrompt } from './context.js';
import { serverRequest } from './server.js';
import { splitThinking } from './thinking.js';

const MAX_WORDS = 8;

/** Kleine Modelle schreiben gern mehr als verlangt. Es zählt nur die erste Zeile, ohne Satzzeichen. */
export function readWords(text) {
  const [line = ''] = text.split('\n').filter((l) => l.trim());
  const words = line.replace(/^[^:]*:/, '').match(/[\p{L}\p{N}]+(?:[-.’'][\p{L}\p{N}]+)*/gu) ?? [];
  return words.slice(0, MAX_WORDS).join(' ');
}

/** @returns {{enough: boolean, next: string}} Ohne klares Nein gelten die Fundstellen als ausreichend. */
export function readDecision(text) {
  const no = text.match(/^[^\p{L}]*(?:nein|no)(?!\p{L})([^]*)/iu);
  return no ? { enough: false, next: readWords(no[1].replace(/^[^\p{L}\p{N}]+/u, '')) } : { enough: true, next: '' };
}

/** Eine kurze Frage an das Modell, immer ohne Thinking. */
async function ask(model, info, task, input) {
  const full = { ...input, model: info, thinking: false, task };
  const parts = buildContext(full);
  const request = info.source === 'server' ? serverRequest(info, toMessages(parts), false) : null;
  const prompt = toPrompt(parts);
  const { text } = await model.generate({ prompt, params: { ...SEARCH_SAMPLING, max_tokens: 48 }, request, input: full }, () => {});
  return { prompt: request ? JSON.stringify(request, null, 2) : prompt, text: splitThinking(text).answer };
}

/** Das Modell formuliert Suchwörter. */
export async function askForWords(model, info, { question, previous, today, tried = [] }) {
  const { system, words } = t.research;
  const asked = await ask(model, info, 'words', { system, today, question: words({ question, previous, tried }) });
  return { ...asked, words: readWords(asked.text) };
}

/** Das Modell entscheidet, ob die Fundstellen reichen, und nennt sonst neue Suchwörter. */
export async function askIfEnough(model, info, { question, hits, today, tried, spotlighting }) {
  const { system, check } = t.research;
  const asked = await ask(model, info, 'check', { system, today, hits, spotlighting, question: check({ question, tried }) });
  return { ...asked, ...readDecision(asked.text) };
}
