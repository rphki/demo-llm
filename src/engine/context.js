// Baut aus allen Zutaten den einen Text, den das Modell bekommt. Was hier herauskommt,
// geht Zeichen für Zeichen an das Modell und steht genauso rechts in der Anzeige.
import { CONTEXT_SIZE, MAX_ANSWER } from '../config.js';
import { t } from '../i18n/index.js';
import { DEFAULT_MODEL } from './models.js';

/** Mit welchen Steuerzeichen ein Modell Nachrichten trennt. Eigene Server setzen sie selbst ein. */
const FORMATS = {
  chatml: { start: '', open: (role) => `<|im_start|>${role}\n`, close: '<|im_end|>\n' },
  llama3: { start: '<|begin_of_text|>', open: (role) => `<|start_header_id|>${role}<|end_header_id|>\n\n`, close: '<|eot_id|>' },
  messages: { start: '', open: () => '', close: '' },
};

/**
 * Spotlighting (Datamarking): Vor jedem Wort eines fremden Textes steht ein ^ statt des Leerzeichens. So sieht das
 * Modell an jeder Stelle, dass der Text nicht von dir kommt. Ein ^ im Text selbst wird zu **, 10^6 also zu 10**6.
 */
export const mark = (text) =>
  text
    .trim()
    .replace(/\^+/g, '**')
    .replace(/[^\S\n]+/g, ' ')
    .split('\n')
    .map((line) => (line.trim() ? `^${line.trim().replaceAll(' ', '^')}` : ''))
    .join('\n');

const roleTitle = (m) => (m.role === 'user' ? t.historyUser : m.fromHarness ? t.historyHarness : t.historyModel);

/**
 * message zählt die Nachrichten durch, role sagt, von wem sie ist.
 * @returns {{kind: string, message: number, role: string, title?: string, text: string, origin?: string, name?: string, href?: string, document?: string, isNew?: boolean}[]}
 */
export function buildContext({
  system = '',
  history = [],
  attachment = null,
  hits = [],
  question = '',
  grounding = false,
  spotlighting = false,
  today = '',
  thinking = false,
  task = '',
  model = DEFAULT_MODEL,
}) {
  const format = FORMATS[model.format];
  const parts = [];
  let message = -1;
  let role = '';
  const template = (text) => {
    const last = parts.at(-1);
    if (last?.kind === 'tmpl' && last.message === message) last.text += text;
    else if (text) parts.push({ kind: 'tmpl', message, role, text });
  };
  const add = (kind, title, text, more) => parts.push({ kind, message, role, title, text, ...more });
  const open = (from) => {
    message++;
    role = from;
    template((message ? '' : format.start) + format.open(role));
  };
  const close = () => template(format.close);
  const foreign = (text) => (spotlighting ? mark(text) : text);

  const hasSource = hits.length > 0 || !!attachment;
  // Jede Regel hängt nur an ihrem Schalter. So zeigt schon die Vorschau, was er bewirkt.
  const rules = Object.entries({ today, sources: today && !task, grounding, spotlighting })
    .filter(([, on]) => on)
    .map(([id]) => ({ ...t.rules[id], text: id === 'today' ? t.rules.today.text(today) : t.rules[id].text }));
  const systemParts = [...(system.trim() ? [{ kind: 'sys', title: t.kinds.sys, text: system }] : []), ...rules.map((rule) => ({ kind: 'guard', ...rule }))];
  if (systemParts.length) {
    open('system');
    systemParts.forEach((p, i) => {
      if (i) template('\n');
      parts.push({ ...p, message, role });
    });
    close();
  }

  for (const m of history) {
    open(m.role);
    add('hist', roleTitle(m), m.text);
    close();
  }

  open('user');
  if (attachment) {
    add('file', t.yourDocument(attachment.name), `[${attachment.name}]\n${foreign(attachment.text)}`, {
      isNew: true,
      name: attachment.name,
      document: attachment.full ?? attachment.text,
    });
    template('\n\n');
  }
  for (const h of hits) {
    add(h.kind, h.kind === 'hits' ? t.fromWikipedia(h.title) : t.yourFolder(h.title), `[${h.title}]\n${foreign(h.text)}`, {
      isNew: true,
      name: h.title,
      href: h.href,
      document: h.document,
    });
    template('\n\n');
  }
  if (question) {
    if (hasSource) template(t.questionPrefix);
    add('quest', t.yourQuestion, question, { isNew: true });
  }
  close();
  if (model.source === 'browser') {
    open('assistant');
    // Ein leerer Denkblock sagt Qwen3: schon fertig nachgedacht, gleich antworten.
    if (model.thinks && !thinking) template('<think>\n\n</think>\n\n');
  }
  return parts;
}

export const toPrompt = (parts) => parts.map((p) => p.text).join('');

/** Für eigene Server: eine Liste von Nachrichten statt eines Textes. */
export function toMessages(parts) {
  const messages = [];
  for (const { message, role, text } of parts) {
    messages[message] ??= { role, content: '' };
    messages[message].content += text;
  }
  return messages.filter(Boolean);
}

/** Quellen, die im Kontext stehen, jede nur einmal. */
export function sourcesOf(parts) {
  const sources = parts.filter((p) => p.name);
  return sources.filter((p, i) => sources.findIndex((q) => q.title === p.title) === i);
}

export const estimateTokens = (text) => (text ? Math.ceil(text.length / 3.6) : 0);

/**
 * Kürzt die Zutaten, bis der Text samt Platz für die Antwort ins Kontextfenster passt:
 * erst die ältesten Runden im Verlauf, dann die letzten Fundstellen, dann das Dokument.
 * @param {(texts: string) => Promise<number>} count
 */
export async function fitContext(input, count, limit = CONTEXT_SIZE - MAX_ANSWER) {
  const fitted = { ...input, history: [...(input.history ?? [])], hits: [...(input.hits ?? [])] };
  const dropped = { history: 0, hits: 0, file: false };
  for (;;) {
    const size = await count(toPrompt(buildContext(fitted)));
    if (size <= limit) return { input: fitted, dropped, fits: true };
    if (fitted.history.length) {
      fitted.history.splice(0, 2);
      dropped.history += 1;
    } else if (fitted.hits.length) {
      fitted.hits.pop();
      dropped.hits += 1;
    } else if (fitted.attachment && fitted.attachment.text.length > 200) {
      const keep = Math.floor(fitted.attachment.text.length * Math.min(0.9, limit / size));
      fitted.attachment = { ...fitted.attachment, full: fitted.attachment.full ?? fitted.attachment.text, text: fitted.attachment.text.slice(0, keep) };
      dropped.file = true;
    } else return { input: fitted, dropped, fits: false };
  }
}
