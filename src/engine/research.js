// Agentische Suche: Das Modell formuliert die Suchwörter, wählt Artikel aus und belegt, dass die Fundstellen reichen.
import { SEARCH_SAMPLING } from '../config.js';
import { t } from '../i18n/index.js';
import { buildContext, mark, toMessages, toPrompt } from './context.js';
import { serverRequest } from './server.js';
import { splitWords } from './search.js';
import { splitThinking } from './thinking.js';

const MAX_WORDS = 8;
const MAX_PICKS = 3;
const MIN_EVIDENCE = 4;

/** Kleine Modelle schreiben gern mehr als verlangt. Es zählt nur die erste Zeile, ohne Satzzeichen. */
export function readWords(text) {
  const [line = ''] = text.split('\n').filter((l) => l.trim());
  const words = line.replace(/^[^:]*:/, '').match(/[\p{L}\p{N}]+(?:[-.’'][\p{L}\p{N}]+)*/gu) ?? [];
  return words.slice(0, MAX_WORDS).join(' ');
}

/** Liest Nummern aus der Antwort, gezählt ab 1. */
export function readPicks(text, count) {
  const numbers = (text.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= count);
  return [...new Set(numbers)].slice(0, MAX_PICKS);
}

const plain = (text) => ` ${splitWords(text).join(' ')} `;

/** Steht der Satz Wort für Wort im Text? Satzzeichen und Großschreibung zählen nicht. */
export const contains = (text, sentence) => plain(text).includes(plain(sentence));

/**
 * Sucht in der Antwort des Modells einen Satz, der wirklich in den Fundstellen steht.
 * Sehr kurze Stücke zählen nicht, die kommen auch zufällig vor.
 * @returns {string} leer, wenn es keinen gibt
 */
export function findEvidence(text, hits) {
  const lines = text.split('\n');
  // Nach einer Zahl ist der Punkt meist kein Satzende, etwa bei „6. Mai“.
  const candidates = [text, ...lines, ...lines.map((l) => l.replace(/^[^:]*:/, '')), ...text.split(/(?<=[^\s\d][.!?])\s+(?=\p{Lu})/u)];
  const found = candidates.find((c) => splitWords(c).length >= MIN_EVIDENCE && hits.some((h) => contains(h.text, c))) ?? '';
  return found.trim().replace(/^["„“»«]+|["„“»«]+$/g, '');
}

/** Eine kurze Frage an das Modell, immer ohne Thinking. */
async function ask(model, info, task, maxTokens, input) {
  const full = { ...input, model: info, thinking: false, task };
  const parts = buildContext(full);
  const request = info.source === 'server' ? serverRequest(info, toMessages(parts), false) : null;
  const prompt = toPrompt(parts);
  const { text } = await model.generate({ prompt, params: { ...SEARCH_SAMPLING, max_tokens: maxTokens }, request, input: full }, () => {});
  return { prompt: request ? JSON.stringify(request, null, 2) : prompt, text: splitThinking(text).answer };
}

/** Das Modell formuliert Suchwörter. */
export async function askForWords(model, info, { question, previous, today, tried = [] }) {
  const { system, words } = t.research;
  const asked = await ask(model, info, 'words', 48, { system, today, question: words({ question, previous, tried }) });
  return { ...asked, words: readWords(asked.text) };
}

/** Das Modell sieht Titel und Anfang der gefundenen Artikel und wählt aus, welche die App liest. */
export async function askForPicks(model, info, { question, previous, today, articles, spotlighting }) {
  const { system, pick } = t.research;
  const list = articles.map((a, i) => `${i + 1}. ${a.title}: ${a.preview}`).join('\n');
  const asked = await ask(model, info, 'pick', 24, { system, today, question: pick({ question, previous, list: spotlighting ? mark(list) : list }) });
  return { ...asked, picks: readPicks(asked.text, articles.length) };
}

/** Das Modell schreibt den Satz ab, der die Frage beantwortet. Die App prüft, ob er wirklich dort steht. */
export async function askForEvidence(model, info, { question, previous, hits, today, spotlighting }) {
  const { system, check } = t.research;
  const asked = await ask(model, info, 'check', 160, { system, today, hits, spotlighting, question: check({ question, previous }) });
  const evidence = findEvidence(asked.text, hits);
  // Ein klares Nein ist etwas anderes als ein erfundener Satz.
  const refused = !evidence && /^[^\p{L}]*(?:nein|no)(?!\p{L})/iu.test(asked.text);
  return { ...asked, evidence, refused, enough: !!evidence };
}
