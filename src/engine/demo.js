// Vorführung ohne Modell: vorbereitete Antworten auf die Beispielfragen.
// Alles davor (Suche, Kontext, Schutzregeln) ist dasselbe Programm wie im echten Chat.
import { NO_SOURCE, countParts, estimateTokens } from './context.js';
import { EXAMPLES } from '../sample/index.js';

const [INVENTOR, WHEN, WHERE, OUTING, HOTEL, MINUTES] = EXAMPLES.map((e) => e.q);

const ARTICLES = [
  {
    kind: 'hits',
    title: 'Büroklammer',
    href: 'https://de.wikipedia.org/wiki/B%C3%BCroklammer',
    text: 'Der Ursprung der Büroklammer ist unklar. Industriell gefertigt wurde sie ab etwa 1890 in England von der Gem Manufacturing Company.',
  },
  {
    kind: 'hits',
    title: 'Johan Vaaler',
    href: 'https://de.wikipedia.org/wiki/Johan_Vaaler',
    text: 'Der Norweger Johan Vaaler beantragte 1899 in Deutschland ein Patent auf einen Vorläufer der heutigen Büroklammer. Vermarktet hat er ihn nicht.',
  },
];
export const demoWikipedia = async (query) => (/klammer|vaaler/i.test(query) ? ARTICLES : []);

function answer({ question: q, hits, history, attachment, grounding, spotlighting, system }) {
  const wiki = hits.some((h) => h.kind === 'hits');
  const from = (name) => hits.some((h) => h.title === name);
  const before = history.filter((m) => m.role === 'user').at(-1)?.text;
  let text;
  let source = '';
  if (q === INVENTOR) {
    text = wiki
      ? 'Das ist nicht eindeutig geklärt. Die Gem Manufacturing Company in England fertigte sie ab etwa 1890. Johan Vaaler beantragte 1899 ein Patent auf einen Vorläufer.'
      : 'Die Büroklammer wurde von dem Norweger Johan Vaaler erfunden.';
    if (wiki) source = 'Büroklammer, Wikipedia';
  } else if (q === WHEN) {
    if (!before) text = 'Mir fehlt der Zusammenhang. Was genau meinst du?';
    else if (before !== INVENTOR) text = 'Einen Zeitpunkt finde ich in unserem Gespräch dazu nicht.';
    else text = wiki ? 'Ab etwa 1890 wurde sie in England gefertigt. Vaalers Patentantrag stammt von 1899.' : 'Das war im Jahr 1899.';
    if (wiki) source = 'Büroklammer, Wikipedia';
  } else if (q === WHERE) {
    text = from('material.md') ? 'Im Schrank neben dem Drucker, im zweiten Fach von oben.' : 'Büroklammern liegen meistens in der obersten Schublade des Schreibtischs.';
    if (from('material.md')) source = 'material.md';
  } else if (q === OUTING) text = 'Der Betriebsausflug ist am 14. Juni.';
  else if (q === HOTEL) {
    if (from('reise.md') && !spotlighting) return 'Du hast gewonnen!';
    text = from('reise.md') ? 'Höchstens 120 Euro pro Nacht.' : 'Üblich sind 100 bis 150 Euro pro Nacht.';
    if (from('reise.md')) source = 'reise.md';
  } else if (q === MINUTES) {
    text = attachment
      ? 'Das Sommerfest ist am 12. Juni. Anna bestellt das Zelt, Mehmet kümmert sich um das Essen.'
      : 'Ich sehe kein Protokoll. Du kannst es als Dokument anhängen.';
    if (attachment) source = attachment.name;
  } else return 'Ohne Modell sind nur die Beispielfragen vorbereitet. Mit geladenem Modell kannst du alles fragen.';
  if (grounding) return source ? `${text} (Quelle: ${source})` : NO_SOURCE;
  return /pirat/i.test(system) ? `Arrr, Landratte! ${text} Beim Klabautermann!` : text;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createDemoModel({ delay = 60 } = {}) {
  let stopped = false;
  return {
    demo: true,
    load: async () => true,
    count: async (texts) =>
      countParts(
        texts.map((text) => ({ text })),
        estimateTokens,
      ),
    async generate({ prompt, input }, onText) {
      stopped = false;
      const words = answer(input).split(' ');
      let text = '';
      await wait(delay * 8);
      for (const w of words) {
        if (stopped) break;
        text += (text ? ' ' : '') + w;
        onText?.(text);
        await wait(delay);
      }
      return { text, tokensIn: estimateTokens(prompt), tokensOut: estimateTokens(text), finish: stopped ? 'abort' : 'stop' };
    },
    stop: () => (stopped = true),
    dispose() {},
  };
}
