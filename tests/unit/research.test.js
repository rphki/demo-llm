import { afterEach, describe, expect, it, vi } from 'vitest';
import { readHeadings, readPicks, readTitle, readYes } from '../../src/engine/research.js';
import { bestSections, chosenSections, headingsOf } from '../../src/engine/search.js';
import { cleanArticle, findArticles, readArticles } from '../../src/engine/wikipedia.js';

describe('Antworten des Modells bei der Suche', () => {
  it('liest den Titel', () => {
    expect(readTitle('Paphos".')).toBe('Paphos');
    expect(readTitle('\nTitel: „Olaf Scholz“\nWeil das passt.')).toBe('Olaf Scholz');
    expect(readTitle('**Faust. Eine Tragödie.**')).toBe('Faust. Eine Tragödie');
    expect(readTitle('Star Trek: Picard')).toBe('Star Trek: Picard');
    expect(readTitle('')).toBe('');
  });
  it('liest Nummern', () => {
    expect(readPicks('2, 5 und 2, dann 11, 1', 10)).toEqual([2, 5, 1]);
    expect(readPicks('1, 2, 3, 4, 5', 10)).toEqual([]);
    expect(readPicks('keine', 10)).toEqual([]);
  });
  it('findet die genannten Überschriften', () => {
    const headings = ['Geschichte', 'Geschichte des Amtes', 'Sehenswürdigkeiten', 'Klima'];
    expect(readHeadings('Sehenswürdigkeiten" und "Geschichte des Amtes".\nKlima', headings)).toEqual(['Sehenswürdigkeiten', 'Geschichte des Amtes']);
    expect(readHeadings('Essen', headings)).toEqual([]);
  });
  it('nimmt Einleitung und gewählte Abschnitte samt Unterabschnitten', () => {
    const text = 'Paphos ist eine Stadt.\n\n## Klima\nMild.\n\n## Sehenswürdigkeiten\n### Burg\nAm Hafen.\n\n## Verkehr\nBus.';
    expect(headingsOf(text)).toEqual(['Klima', 'Sehenswürdigkeiten', 'Burg', 'Verkehr']);
    const parts = chosenSections({ title: 'Paphos', href: 'x', text }, ['Sehenswürdigkeiten'], 'Paphos').map((s) => s.text);
    expect(parts).toHaveLength(2);
    expect(parts[1]).toContain('Am Hafen.');
    expect(parts[1]).not.toContain('Bus');
  });
  it('erkennt Ja', () => {
    expect(['JA', ' **Yes**, it does', 'NEIN', 'Jahr', ''].map(readYes)).toEqual([true, true, false, false, false]);
  });
});

describe('Wikipedia', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** Antwortet wie die Schnittstelle von Wikipedia. */
  const wikipedia = (articles, matches = () => true) => {
    const page = (a) => ({
      pageid: articles.indexOf(a) + 1,
      index: articles.indexOf(a) + 1,
      title: a.title,
      fullurl: `https://x/${a.title}`,
      pageprops: a.many && { disambiguation: '' },
    });
    const fetch = vi.fn(async (url) => {
      const params = new URL(url).searchParams;
      const pages = params.get('titles')
        ? [articles.map(page).find((p) => p.title === params.get('titles')) ?? { title: params.get('titles'), missing: true }]
        : params.get('generator')
          ? articles
              .filter((a) => matches(params.get('gsrsearch'), a))
              .map(page)
              .reverse()
          : [{ extract: articles[params.get('pageids') - 1].text }];
      return { ok: true, json: async () => ({ query: { pages } }) };
    });
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };
  const titles = async (query) => (await findArticles(query, 5)).map((a) => a.title + (a.named ? '!' : ''));

  it('nimmt Einleitung und passende Abschnitte aus ganzen Artikeln', async () => {
    const filler = 'Ohne Bezug steht hier ein langer Satz. '.repeat(20);
    wikipedia([
      {
        title: 'Bundeskanzler',
        text: `Der Bundeskanzler leitet die Regierung. Amtsinhaber ist Friedrich Merz.\n\n== Geschichte ==\n${filler}\n\n== Amtszeit ==\nOlaf Scholz war von 2021 bis 2025 Bundeskanzler.`,
      },
      { title: 'Gartenbau', text: filler },
    ]);
    const hits = bestSections(await readArticles(await findArticles('Bundeskanzler Scholz', 5)), 'Bundeskanzler Scholz');
    expect(new Set(hits.map((h) => h.title))).toEqual(new Set(['Bundeskanzler']));
    const text = hits.map((h) => h.text).join('\n');
    expect(text).toContain('Friedrich Merz');
    expect(text).toContain('2021 bis 2025');
  });
  it('stellt den Artikel mit dem gesuchten Titel nach vorn', async () => {
    wikipedia([{ title: 'Bier auf Zypern' }, { title: 'Paphos' }, { title: 'Bundeskanzler (Deutschland)' }]);
    expect(await titles('Paphos')).toEqual(['Paphos!', 'Bier auf Zypern', 'Bundeskanzler (Deutschland)']);
    expect(await titles('Bundeskanzler von Deutschland')).toEqual(['Bundeskanzler (Deutschland)!', 'Bier auf Zypern', 'Paphos']);
  });
  it('füllt mit einzelnen Wörtern auf und lässt Begriffsklärungen weg', async () => {
    wikipedia([{ title: 'Zug' }, { title: 'Mond' }, { title: 'Zug (Begriffe)', many: true }], (q, a) => (q.includes(' OR ') ? true : a.title === 'Mond'));
    expect(await titles('Zug Mond')).toEqual(['Mond', 'Zug']);
  });
  it('lässt den Anhang samt Unterabschnitten weg', () => {
    const text = cleanArticle('Anfang\n\n== Teil ==\nText\n=== Tiefer ===\nMehr\n\n== Literatur ==\nBuch\n=== Alt ===\nBuch 2\n\n== Ende ==\nSchluss');
    expect(text).toContain('## Teil\nText');
    expect(text).toContain('### Tiefer');
    expect(text).not.toContain('Buch');
    expect(text).toContain('## Ende\nSchluss');
  });
});
