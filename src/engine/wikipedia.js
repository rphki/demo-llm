import { lang } from '../i18n/index.js';
import { bestSections } from './search.js';

const ARTICLES = 5;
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

const findArticles = async (gsrsearch, signal) =>
  (await request({ generator: 'search', gsrsearch, gsrlimit: String(ARTICLES), gsrnamespace: '0', prop: 'info', inprop: 'url' }, signal))
    .sort((a, b) => a.index - b.index)
    .map((p) => ({ id: p.pageid, title: p.title, href: p.fullurl }));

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

/**
 * Sucht Artikel, liest sie ganz und liefert die passendsten Abschnitte.
 * Erst mit allen Wörtern zusammen, ohne Treffer dann mit irgendeinem davon.
 * @param {string} query Suchwörter
 * @param {{question?: string, onFound?: (articles: {title: string, href: string}[]) => void, signal?: AbortSignal}} options
 */
export async function searchWikipedia(query, { question = '', onFound, signal } = {}) {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  let found = await findArticles(words.join(' '), signal);
  if (!found.length && words.length > 1) found = await findArticles(words.join(' OR '), signal);
  onFound?.(found.map(({ title, href }) => ({ title, href })));
  const read = await Promise.allSettled(found.map((a) => readArticle(a, signal)));
  const articles = read.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (found.length && !articles.length) throw read[0].reason;
  return bestSections(articles, `${query} ${question}`);
}
