import { lang } from '../i18n/index.js';

// Stichwortsuche ohne Modell: Wörter auf einen groben Stamm kürzen und vergleichen.
const STOP = {
  de: new Set(
    `aber alle als also am an auch auf aus bei beim bin bis bist bitte da damit dann das dass dein deine dem den denn der des die dies diese dieser dieses dir doch du durch ein eine einem einen einer eines er es etwas euer eure fasse für gab geht gewesen gib gibt habe haben hat hatte hattest hier ich ihm ihn ihr ihre im in ins ist ja kann kannst kein keine können mach macht mal man mehr mein meine mich mir mit möchte muss nach nenne nicht noch nun nur ob oder sag sage sagen schon sehr sein seine sich sie sind so soll sollen über um und uns unser unsere unserem unseren unserer unter viel viele vom von vor wann war waren warum was weil welche welcher welches wem wen wenn wer werden wie wieso wieviel wir wird wo wurde wurden zeig zeige zu zum zur zwischen darf dürfen steht stehen liegt liegen finde find finden erklär erkläre erzähl erzähle`.split(
      ' ',
    ),
  ),
  en: new Set(
    `a about all also am an and any are as at be been but by can could did do does find for from get gets had has have he her here his how i if in into is it its just let like many may me more most much must my no not now of on one or our out per please say says she should show so some tell than that the their them then there these they this those to too up us use very was we were what when where which who whom whose why will with would you your`.split(
      ' ',
    ),
  ),
};

export const splitWords = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Suchwörter in der Schreibweise der Frage, ohne Füllwörter und Doppelte. */
export function keywords(text) {
  const seen = new Set();
  return (text.match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => {
    const l = w.toLowerCase();
    if (STOP[lang].has(l) || seen.has(l) || (l.length < 2 && !/\d/.test(l))) return false;
    seen.add(l);
    return true;
  });
}

/** Steht in einer langen Anfrage eine Frage, zählt nur sie. Vorgaben zur Form der Antwort gehören nicht in die Suche. */
function askingPart(text) {
  const questions = text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim().endsWith('?'));
  return questions.length ? questions.join(' ') : text;
}

/** Bei kurzen Anschlussfragen kommen die Wörter der vorigen Frage dazu. */
export function queryFor(question, previousQuestion = '') {
  const own = keywords(askingPart(question));
  if (own.length >= 2 || !previousQuestion) return own.join(' ');
  const lower = own.map((w) => w.toLowerCase());
  return [...own, ...keywords(previousQuestion).filter((w) => !lower.includes(w.toLowerCase()))].join(' ');
}

const fold = (w) => w.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');

const ENDINGS = { de: ['ern', 'en', 'er', 'es', 'em', 'e', 'n', 's'], en: ['ing', 'ed', 'es', 'e', 's'] };

export function stem(word) {
  const w = fold(word.toLowerCase());
  for (const end of ENDINGS[lang]) if (w.endsWith(end) && w.length - end.length >= 4) return w.slice(0, -end.length);
  return w;
}

/** Findet auch Zusammensetzungen: „Urlaub“ trifft „Urlaubstage“. */
const matches = (term, word) => word === term || (term.length >= 4 && word.startsWith(term)) || (term.length >= 5 && word.includes(term));

const MAX_CHUNK = 700;

/** Teilt einen Text an Überschriften und Absätzen in Abschnitte. */
export function chunk(text) {
  const out = [];
  let heading = '';
  let current = '';
  const flush = () => {
    if (current.trim()) out.push((heading && !current.startsWith(heading) ? `${heading}\n` : '') + current.trim());
    current = '';
  };
  for (const block of text.replace(/\r/g, '').split(/\n(?=#{1,6} )|\n\s*\n/)) {
    const h = block.match(/^#{1,6} .*/);
    if (h) {
      flush();
      heading = h[0];
      // Eine Überschrift ohne eigenen Text gehört zum nächsten Absatz.
      if (block.trim() === heading) continue;
    }
    for (const piece of block.length > MAX_CHUNK ? hardSplit(block) : [block]) {
      if (current && current.length + piece.length > MAX_CHUNK) flush();
      current += (current ? '\n\n' : '') + piece;
    }
  }
  flush();
  return out;
}

function hardSplit(text) {
  const pieces = [];
  let rest = text;
  while (rest.length > MAX_CHUNK) {
    const window = rest.slice(0, MAX_CHUNK);
    const cut = Math.max(window.lastIndexOf('\n'), window.lastIndexOf('. ') + 1, window.lastIndexOf(' '));
    const at = cut > MAX_CHUNK / 3 ? cut : MAX_CHUNK;
    pieces.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

/** Sortiert Abschnitte nach den Suchwörtern. Ein bonus hebt einen Abschnitt, auch wenn kein Wort vorkommt. */
function rank(chunks, query) {
  const terms = [...new Set(keywords(query).map(stem))];
  const found = terms.map((t) => chunks.map((c) => [...c.words].some((w) => matches(t, w))));
  // Seltene Wörter zählen mehr als Wörter, die überall vorkommen.
  const weight = found.map((f) => Math.log(1 + chunks.length / (1 + f.filter(Boolean).length)));
  const all = weight.reduce((a, b) => a + b, 0);
  const scored = chunks.map((c, i) => ({ c, score: terms.reduce((s, _, t) => s + (found[t][i] ? weight[t] : 0), 0) })).filter((x) => x.score > 0 || x.c.bonus);
  const best = Math.max(...scored.map((x) => x.score));
  const place = ({ c, score }) => score + all * (c.bonus ?? 0);
  return scored
    .filter((x) => place(x) >= best / 2)
    .sort((a, b) => place(b) - place(a))
    .map((x) => x.c);
}

const wordsOf = (text) => new Set(splitWords(text).map(stem));

/**
 * Durchsucht Dateien und liefert die besten Abschnitte, je mit dem ganzen Text der Datei zum Nachlesen.
 * @param {{name: string, text: string}[]} files
 */
export function searchFiles(files, query, limit = 3) {
  const chunks = files.flatMap((f) => chunk(f.text).map((text) => ({ title: f.name, document: f.text, text, words: wordsOf(text) })));
  return rank(chunks, query)
    .slice(0, limit)
    .map((c) => ({ kind: 'docs', title: c.title, text: c.text, document: c.document }));
}

/**
 * Nimmt aus ganzen Artikeln die passendsten Abschnitte, höchstens drei je Artikel.
 * Einleitungen zählen mehr, am meisten die des ersten Artikels. Dort steht meist das Wichtigste.
 * @param {{title: string, href: string, text: string}[]} articles beste zuerst
 */
export function bestSections(articles, query, limit = 4) {
  const chunks = articles.flatMap((a, nr) => chunk(a.text).map((text, i) => ({ ...a, text, words: wordsOf(`${a.title} ${text}`), bonus: i ? 0 : 0.5 / (nr + 1) })));
  const taken = new Map();
  return rank(chunks, query)
    .filter(({ title }) => {
      taken.set(title, (taken.get(title) ?? 0) + 1);
      return taken.get(title) <= 3;
    })
    .slice(0, limit)
    .map(({ title, href, text }) => ({ kind: 'hits', title, href, text }));
}

const HEADING = /^(#{2,6}) (.*)$/;
const MAX_HEADINGS = 40;

/** Überschriften eines Artikels. Bei sehr langen Artikeln nur die obersten. */
export function headingsOf(text) {
  const found = text
    .split('\n')
    .map((line) => line.match(HEADING))
    .filter(Boolean)
    .map(([, marks, name]) => ({ level: marks.length, name }));
  return (found.length > MAX_HEADINGS ? found.filter((h) => h.level === 2) : found).slice(0, MAX_HEADINGS).map((h) => h.name);
}

/** Alles unter einer Überschrift, auch die Unterabschnitte. */
function sectionOf(text, name) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.match(HEADING)?.[2] === name);
  if (start < 0) return '';
  const level = lines[start].match(HEADING)[1].length;
  const length = lines.slice(start + 1).findIndex((l) => l.match(HEADING)?.[1].length <= level);
  return lines.slice(start, length < 0 ? undefined : start + 1 + length).join('\n');
}

/** Die Einleitung und aus jedem gewählten Abschnitt die zwei passendsten Stücke. */
export function chosenSections({ title, href, text }, names, query) {
  const picked = names.flatMap((name) => {
    const chunks = chunk(sectionOf(text, name)).map((part, i) => ({ text: part, words: wordsOf(part), bonus: i ? 0 : 0.5 }));
    return rank(chunks, query)
      .slice(0, 2)
      .map((c) => c.text);
  });
  return [...new Set([...chunk(text).slice(0, 1), ...picked])].map((part) => ({ kind: 'hits', title, href, text: part }));
}
