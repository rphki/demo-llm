import { lang } from '../i18n/index.js';
import { keywords, stem } from './search.js';

// Abschnitte am Ende eines Artikels, in denen nur Verweise stehen.
const APPENDIX = /^(einzelnachweise|weblinks|literatur|siehe auch|anmerkungen|quellen|references|external links|further reading|see also|notes|bibliography|sources)$/i;

async function request(params, signal) {
  const query = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...params });
  const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${query}`, { signal });
  if (!res.ok) throw new Error(`Wikipedia answered with ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.info);
  return data.query?.pages ?? [];
}

// Zu jedem Artikel gleich den Anfang. Seiten, die nur Bedeutungen aufzählen, fallen weg.
const PREVIEW = { prop: 'info|extracts|pageprops', ppprop: 'disambiguation', inprop: 'url', exintro: '1', explaintext: '1', exchars: '160', exlimit: 'max' };

const articlesFrom = (pages) =>
  pages
    .filter((p) => p.pageid && !(p.pageprops && 'disambiguation' in p.pageprops))
    .map((p) => ({ id: p.pageid, title: p.title, href: p.fullurl, preview: (p.extract ?? '').replace(/\s+/g, ' ').trim() }));

const search = async (gsrsearch, limit, signal) => {
  const pages = await request({ generator: 'search', gsrsearch, gsrlimit: String(limit), gsrnamespace: '0', ...PREVIEW }, signal);
  return articlesFrom(pages.sort((a, b) => a.index - b.index));
};

/** Der Artikel mit genau diesem Titel, auch über eine Weiterleitung. */
const lookUp = async (titles, signal) => articlesFrom(await request({ titles, redirects: '1', ...PREVIEW }, signal));

const sameWords = (a, b) => {
  const [x, y] = [a, b].map((text) => [...new Set(keywords(text).map(stem))].sort().join(' '));
  return x === y;
};

/**
 * Sucht Artikel, erst mit allen Wörtern zusammen, dann füllen Artikel mit einzelnen Wörtern auf.
 * Gibt es einen Artikel, der so heißt wie die Suche, steht er vorn und ist mit named markiert.
 * @returns {Promise<{id: number, title: string, href: string, preview: string, named: boolean}[]>} beste zuerst
 */
export async function findArticles(query, limit, signal) {
  const words = query.match(/[\p{L}\p{N}]+(?:[-.’'][\p{L}\p{N}]+)*/gu) ?? [];
  if (!words.length) return [];
  const [exact, all] = await Promise.all([lookUp(query.replace(/[|#<>[\]{}]/g, ' ').trim(), signal), search(words.join(' '), limit, signal)]);
  const found = [...exact, ...all];
  if (found.length < limit && words.length > 1) {
    const important = keywords(query);
    found.push(...(await search((important.length ? important : words).join(' OR '), limit, signal)));
  }
  const named = (exact[0] ?? found.find((a) => sameWords(a.title, query)))?.id;
  return found
    .filter((a, i) => found.findIndex((b) => b.id === a.id) === i)
    .map((a) => ({ ...a, named: a.id === named }))
    .sort((a, b) => b.named - a.named)
    .slice(0, limit);
}

/** Überschriften bekommen die Form, an der search.js Texte teilt. Der Anhang fällt weg. */
export function cleanArticle(text) {
  let skipping = 0;
  return text
    .split('\n')
    .flatMap((line) => {
      const [, marks, title] = line.match(/^(={2,6})\s*(.+?)\s*\1$/) ?? [];
      if (!marks) return skipping ? [] : [line.trim(), ''];
      if (skipping && marks.length > skipping) return [];
      skipping = APPENDIX.test(title) ? marks.length : 0;
      return skipping ? [] : [`${'#'.repeat(marks.length)} ${title}`];
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Ganze Texte gibt Wikipedia nur einzeln heraus, darum eine Abfrage je Artikel. */
async function readArticle({ id, title, href }, signal) {
  const [page] = await request({ pageids: String(id), prop: 'extracts', explaintext: '1', exsectionformat: 'wiki' }, signal);
  return { title, href, text: cleanArticle(page?.extract ?? '') };
}

/** Liest Artikel ganz. Einzelne Fehlschläge fallen weg. */
export async function readArticles(articles, signal) {
  const read = await Promise.allSettled(articles.map((a) => readArticle(a, signal)));
  const texts = read.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (articles.length && !texts.length) throw read[0].reason;
  return texts;
}
