// Agentische Suche: Das Modell nennt einen Artikel, wählt weitere aus und sortiert unpassende Abschnitte aus.
// Kleine Modelle beantworten gern die Frage, statt bei der Suche zu helfen. Darum steht die Aufgabe immer am Schluss,
// und die App schreibt den Anfang der Antwort vor. Das Modell muss ihn nur noch ergänzen.
import { SEARCH_SAMPLING } from '../config.js';
import { t } from '../i18n/index.js';
import { buildContext, mark, toMessages, toPrompt } from './context.js';
import { serverRequest } from './server.js';
import { splitThinking } from './thinking.js';

const MAX_WORDS = 10;
const MAX_PICKS = 3;

/** Liest einen Titel: erste Zeile, bis zum schließenden Anführungszeichen. */
export function readTitle(text) {
  const [line = ''] = text.split('\n').filter((l) => l.trim());
  const [title] = line
    .replace(/^[^\p{L}\p{N}]*(?:titel|title|artikel|article)[^:]{0,20}:/iu, '')
    .replace(/^[\s"„“”*]+/, '')
    .split(/["“”*]/);
  return title.trim().replace(/\.$/, '').split(/\s+/).slice(0, MAX_WORDS).join(' ');
}

/** Liest Nummern aus der Antwort, gezählt ab 1. Zählt das Modell einfach alle auf, ist das keine Auswahl. */
export function readPicks(text, count) {
  const numbers = (text.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= count);
  const picks = [...new Set(numbers)];
  return picks.length > MAX_PICKS ? [] : picks;
}

/** Findet die Überschriften, die in der Antwort vorkommen, höchstens zwei. Lange zuerst, sonst trifft „Geschichte“ auch „Geschichte des Amtes“. */
export function readHeadings(text, headings) {
  let rest = text.split('\n')[0].toLowerCase();
  const found = [];
  for (const h of [...new Set(headings)].sort((a, b) => b.length - a.length)) {
    const at = rest.indexOf(h.toLowerCase());
    if (at < 0) continue;
    found.push({ h, at });
    rest = rest.slice(0, at) + ' '.repeat(h.length) + rest.slice(at + h.length);
  }
  return found
    .sort((a, b) => a.at - b.at)
    .slice(0, 2)
    .map((f) => f.h);
}

export const readYes = (text) => /^[^\p{L}]*(?:ja|yes)(?!\p{L})/iu.test(text);

/**
 * Eine kurze Frage an das Modell, immer ohne Thinking.
 * Eigene Server nehmen keinen vorgeschriebenen Anfang an, dort muss die Aufgabe allein reichen.
 */
async function ask(model, info, task, { system, today, text, start, maxTokens }) {
  const input = { system, today, question: text, model: info, thinking: false, task };
  const parts = buildContext(input);
  const request = info.source === 'server' ? serverRequest(info, toMessages(parts), false) : null;
  const prompt = toPrompt(parts) + start;
  const { text: answer } = await model.generate({ prompt, params: { ...SEARCH_SAMPLING, max_tokens: maxTokens }, request, input }, () => {});
  return { prompt: request ? JSON.stringify(request, null, 2) : prompt, text: splitThinking(answer).answer };
}

/** Das Modell nennt den Artikel, der am besten passt. tried: Titel, die nichts gebracht haben. */
export async function askForTitle(model, info, { question, previous, today, tried = [] }) {
  const { system, message, title } = t.research;
  const { text, start } = title(tried);
  const asked = await ask(model, info, 'title', { system, today, text: `${message(question, previous)}\n\n${text}`, start, maxTokens: 24 });
  return { ...asked, title: readTitle(asked.text) };
}

/** Das Modell sieht Titel und Anfang der gefundenen Artikel und wählt aus, welche die App liest. */
export async function askForPicks(model, info, { question, previous, today, articles, spotlighting }) {
  const { system, message, pick } = t.research;
  const list = articles.map((a, i) => `${i + 1}. ${a.title}: ${a.preview}`).join('\n');
  const text = `${message(question, previous)}\n\n${spotlighting ? mark(list) : list}\n\n${pick.text}`;
  const asked = await ask(model, info, 'pick', { system, today, text, start: pick.start, maxTokens: 16 });
  return { ...asked, picks: readPicks(asked.text, articles.length) };
}

/** Das Modell sieht die Überschriften eines Artikels und wählt aus, welche Abschnitte in den Kontext kommen. */
export async function askForSections(model, info, { question, previous, article, headings }) {
  const { message, sections } = t.research;
  const text = sections.text(article.title, headings, message(question, previous));
  const asked = await ask(model, info, 'sections', { system: sections.system, text, start: sections.start, maxTokens: 24 });
  return { ...asked, names: readHeadings(asked.text, headings) };
}

/** Das Modell prüft einen einzelnen Abschnitt. */
export async function askIfFits(model, info, { question, previous, section, spotlighting }) {
  const { fits } = t.research;
  const text = fits.text({ question, previous, title: section.title, text: spotlighting ? mark(section.text) : section.text });
  const asked = await ask(model, info, 'fits', { system: fits.system, text, start: fits.start, maxTokens: 4 });
  return { ...asked, fits: readYes(asked.text) };
}
