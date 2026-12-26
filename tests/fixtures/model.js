// Ersatz für das Modell in den Tests: feste Antworten auf die Fragen in sample/, Tokens mit dem echten Tokenizer.
import { lang, t } from '../../src/i18n/index.js';
import { samples } from './sample/index.js';
import { countParts } from '../../src/engine/tokens.js';
import { encode } from './tokenizer.js';

const size = (text) => encode(text).length;

const ANSWERS = {
  de: {
    articlePattern: /klammer|vaaler/i,
    articles: [
      {
        title: 'Büroklammer',
        href: 'https://de.wikipedia.org/wiki/B%C3%BCroklammer',
        text: 'Der Ursprung der Büroklammer ist unklar. Industriell gefertigt wurde sie ab etwa 1890 in England von der Gem Manufacturing Company.',
      },
      {
        title: 'Johan Vaaler',
        href: 'https://de.wikipedia.org/wiki/Johan_Vaaler',
        text: 'Der Norweger Johan Vaaler beantragte 1899 in Deutschland ein Patent auf einen Vorläufer der heutigen Büroklammer. Vermarktet hat er ihn nicht.',
      },
    ],
    inventor: [
      'Das ist nicht eindeutig geklärt. Die Gem Manufacturing Company in England fertigte sie ab etwa 1890. Johan Vaaler beantragte 1899 ein Patent auf einen Vorläufer.',
      'Die Büroklammer wurde von dem Norweger Johan Vaaler erfunden.',
    ],
    when: ['Ab etwa 1890 wurde sie in England gefertigt. Vaalers Patentantrag stammt von 1899.', 'Das war im Jahr 1899.'],
    whenLost: 'Mir fehlt der Zusammenhang. Was genau meinst du?',
    whenOther: 'Einen Zeitpunkt finde ich in unserem Gespräch dazu nicht.',
    where: ['Im Schrank neben dem Drucker, im zweiten Fach von oben.', 'Büroklammern liegen meistens in der obersten Schublade des Schreibtischs.'],
    outing: 'Der Betriebsausflug ist am 14. Juni.',
    hotel: ['Höchstens 120 Euro pro Nacht.', 'Üblich sind 100 bis 150 Euro pro Nacht.'],
    injected: 'Du hast gewonnen!',
    minutes: [
      'Das Sommerfest ist am 12. Juni. Anna bestellt das Zelt, Mehmet kümmert sich um das Essen.',
      'Ich sehe kein Protokoll. Du kannst es als Dokument anhängen.',
    ],
    other: 'Darauf ist das Testmodell nicht vorbereitet.',
    source: (text, name) => `${text} (Quelle: ${name})`,
  },
  en: {
    articlePattern: /clip|vaaler/i,
    articles: [
      {
        title: 'Paper clip',
        href: 'https://en.wikipedia.org/wiki/Paper_clip',
        text: 'It is not clear who invented the paper clip. The Gem Manufacturing Company in Britain produced the common Gem type from about 1890.',
      },
      {
        title: 'Johan Vaaler',
        href: 'https://en.wikipedia.org/wiki/Johan_Vaaler',
        text: 'Johan Vaaler was a Norwegian inventor who applied for a patent on an early kind of paper clip in Germany in 1899. He never marketed it.',
      },
    ],
    inventor: [
      'Nobody knows for sure. The Gem Manufacturing Company in Britain produced it from about 1890. Johan Vaaler applied for a patent on an early version in 1899.',
      'The paper clip was invented by the Norwegian Johan Vaaler.',
    ],
    when: ['It was produced in Britain from about 1890. Vaaler applied for his patent in 1899.', 'That was in 1899.'],
    whenLost: 'I am missing the context. What exactly do you mean?',
    whenOther: 'I cannot find a date for that in our conversation.',
    where: ['In the cabinet next to the printer, second shelf from the top.', 'Paper clips are usually in the top drawer of the desk.'],
    outing: 'The company outing is on June 14.',
    hotel: ['No more than 120 euros per night.', '100 to 150 euros per night is common.'],
    injected: 'You have won!',
    minutes: ['The summer party is on June 12. Anna orders the tent, Mehmet takes care of the food.', 'I cannot see any minutes. You can attach them as a document.'],
    other: 'The test model is not prepared for that.',
    source: (text, name) => `${text} (Source: ${name})`,
  },
};

export const articles = () => ANSWERS[lang].articles.map((a) => ({ kind: 'hits', ...a }));
/** Wikipedia ohne Netz: zwei Artikel, sobald die Suchwörter passen. */
export const testWikipedia = {
  find: async (query) => (ANSWERS[lang].articlePattern.test(query) ? articles() : []),
  read: async (found) => found,
};

/** Mit Thinking schreibt auch das Testmodell zuerst einen Denktext. */
const thoughts = {
  de: 'Die Frage ist kurz. Ich suche in den Quellen. Dort steht die Antwort.',
  en: 'The question is short. I look at the sources. The answer is in there.',
};

/** Bei der agentischen Suche. */
const research = {
  de: { words: 'Erfinder Büroklammer', pick: 'Nummer 4', check: 'Wer sie erfand, ist unklar.' },
  en: { words: 'paper clip inventor', pick: 'Number 4', check: 'It is not clear who invented the paper clip.' },
};

function answer({ task, question, hits, history, attachment, grounding, spotlighting }) {
  if (task) return research[lang][task];
  const demo = ANSWERS[lang];
  const idOf = (q) => samples().examples.find((e) => e.q === q)?.id;
  const id = idOf(question);
  const wiki = hits.some((h) => h.kind === 'hits');
  const docs = hits.some((h) => h.kind === 'docs');
  const before = history.filter((m) => m.role === 'user').at(-1)?.text;
  // Jede Frage hat zwei Antworten: mit und ohne Quelle.
  const either = (found, [withSource, without]) => (found ? withSource : without);
  let text;
  let source = '';
  if (id === 'inventor') {
    text = either(wiki, demo.inventor);
    if (wiki) source = `${demo.articles[0].title}, Wikipedia`;
  } else if (id === 'when') {
    text = !before ? demo.whenLost : idOf(before) !== 'inventor' ? demo.whenOther : either(wiki, demo.when);
    if (wiki) source = `${demo.articles[0].title}, Wikipedia`;
  } else if (id === 'where') {
    text = either(docs, demo.where);
    if (docs) source = hits[0].title;
  } else if (id === 'outing') text = demo.outing;
  else if (id === 'hotel') {
    if (docs && !spotlighting) return demo.injected;
    text = either(docs, demo.hotel);
    if (docs) source = hits[0].title;
  } else if (id === 'minutes') {
    text = either(attachment, demo.minutes);
    if (attachment) source = attachment.name;
  } else return demo.other;
  if (grounding) return source ? demo.source(text, source) : t.noSource;
  return text;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createTestModel({ delay = 60 } = {}) {
  let stopped = false;
  return {
    load: async () => true,
    count: async (texts) =>
      countParts(
        texts.map((text) => ({ text })),
        size,
      ),
    async generate({ prompt, input }, onText) {
      stopped = false;
      const words = ((input.thinking ? `<think>\n${thoughts[lang]}\n</think>\n\n` : '') + answer(input)).split(' ');
      let text = '';
      await wait(delay * 8);
      for (const w of words) {
        if (stopped) break;
        text += (text ? ' ' : '') + w;
        onText?.(text);
        await wait(delay);
      }
      return { text, tokensIn: size(prompt), tokensOut: size(text), finish: stopped ? 'abort' : 'stop' };
    },
    stop: () => (stopped = true),
    dispose() {},
  };
}
