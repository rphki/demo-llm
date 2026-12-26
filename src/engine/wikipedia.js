import { lang } from '../i18n/index.js';

const MAX_EXTRACT = 700;

function shorten(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= MAX_EXTRACT) return t;
  const cut = t.slice(0, MAX_EXTRACT);
  const end = cut.lastIndexOf('. ');
  return end > MAX_EXTRACT / 3 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))} …`;
}

async function request(srsearch, limit, signal) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    generator: 'search',
    gsrsearch: srsearch,
    gsrlimit: String(limit),
    gsrnamespace: '0',
    prop: 'extracts|info',
    exintro: '1',
    explaintext: '1',
    exlimit: 'max',
    inprop: 'url',
  });
  const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params}`, { signal });
  if (!res.ok) throw new Error(`Wikipedia answered with ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.info);
  return (data.query?.pages ?? [])
    .sort((a, b) => a.index - b.index)
    .filter((p) => p.extract?.trim())
    .map((p) => ({ kind: 'hits', title: p.title, text: shorten(p.extract), href: p.fullurl }));
}

/** Sucht erst nach allen Wörtern zusammen, ohne Treffer dann nach irgendeinem davon. */
export async function searchWikipedia(query, { limit = 2, signal } = {}) {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const all = await request(words.join(' '), limit, signal);
  return all.length || words.length < 2 ? all : request(words.join(' OR '), limit, signal);
}
