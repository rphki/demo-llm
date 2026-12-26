import { lang } from '../i18n/index.js';
import { bestSections } from './search.js';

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

const search = async (gsrsearch, limit, signal) =>
  (
    await request(
      {
        generator: 'search',
        gsrsearch,
        gsrlimit: String(limit),
        gsrnamespace: '0',
        prop: 'info|extracts',
        inprop: 'url',
        exintro: '1',
        explaintext: '1',
        exchars: '160',
        exlimit: 'max',
      },
      signal,
    )
  )
    .sort((a, b) => a.index - b.index)
    .map((p) => ({ id: p.pageid, title: p.title, href: p.fullurl, preview: (p.extract ?? '').replace(/\s+/g, ' ').trim() }));

/**
 * Sucht Artikel, erst mit allen Wörtern zusammen, ohne Treffer dann mit irgendeinem davon.
 * @returns {Promise<{id: number, title: string, href: string, preview: string}[]>} beste zuerst
 */
export async function findArticles(query, limit, signal) {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const found = await search(words.join(' '), limit, signal);
  return found.length || words.length < 2 ? found : search(words.join(' OR '), limit, signal);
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

/** Liest Artikel ganz und liefert die Abschnitte, die am besten zu den Suchwörtern passen. */
export async function readArticles(articles, query, signal) {
  const read = await Promise.allSettled(articles.map((a) => readArticle(a, signal)));
  const texts = read.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (articles.length && !texts.length) throw read[0].reason;
  return bestSections(texts, query);
}
