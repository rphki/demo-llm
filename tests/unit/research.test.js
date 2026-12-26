import { afterEach, describe, expect, it, vi } from 'vitest';
import { readDecision, readWords } from '../../src/engine/research.js';
import { cleanArticle, searchWikipedia } from '../../src/engine/wikipedia.js';

describe('Antworten des Modells bei der Suche', () => {
  it('nimmt nur die Suchwörter', () => {
    expect(readWords('\nSuchwörter: „Olaf Scholz“, Kanzler\nWeil das passt.')).toBe('Olaf Scholz Kanzler');
    expect(readWords('Jean-Luc Picard’s')).toBe('Jean-Luc Picard’s');
    expect(readWords('a b c d e f g h i j')).toBe('a b c d e f g h');
    expect(readWords('')).toBe('');
  });
  it('erkennt Ja und Nein', () => {
    expect(readDecision('JA')).toEqual({ enough: true, next: '' });
    expect(readDecision('**NEIN**: Öl Preis 2026')).toEqual({ enough: false, next: 'Öl Preis 2026' });
    expect(readDecision('No, chancellor Germany')).toEqual({ enough: false, next: 'chancellor Germany' });
    expect(readDecision('Norwegen')).toMatchObject({ enough: true });
  });
});

describe('Wikipedia', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** Antwortet wie die Schnittstelle von Wikipedia. */
  const wikipedia = (articles, matches = () => true) => {
    const fetch = vi.fn(async (url) => {
      const params = new URL(url).searchParams;
      const pages = params.get('generator')
        ? matches(params.get('gsrsearch')) && articles.map((a, i) => ({ pageid: i + 1, index: i + 1, title: a.title, fullurl: `https://x/${i}` })).reverse()
        : [{ extract: articles[params.get('pageids') - 1].text }];
      return { ok: true, json: async () => (pages ? { query: { pages } } : {}) };
    });
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };

  it('nimmt Einleitung und passende Abschnitte aus ganzen Artikeln', async () => {
    const filler = 'Ohne Bezug steht hier ein langer Satz. '.repeat(20);
    wikipedia([
      {
        title: 'Bundeskanzler',
        text: `Der Bundeskanzler leitet die Regierung. Amtsinhaber ist Friedrich Merz.\n\n== Geschichte ==\n${filler}\n\n== Amtszeit ==\nOlaf Scholz war von 2021 bis 2025 Bundeskanzler.`,
      },
      { title: 'Gartenbau', text: filler },
    ]);
    const onFound = vi.fn();
    const hits = await searchWikipedia('Bundeskanzler Scholz', { onFound });
    expect(onFound).toHaveBeenCalledWith([expect.objectContaining({ title: 'Bundeskanzler' }), expect.objectContaining({ title: 'Gartenbau' })]);
    expect(hits.map((h) => h.title)).toEqual(['Bundeskanzler', 'Bundeskanzler']);
    const text = hits.map((h) => h.text).join('\n');
    expect(text).toContain('Friedrich Merz');
    expect(text).toContain('2021 bis 2025');
  });
  it('sucht ohne Treffer nach einzelnen Wörtern', async () => {
    const fetch = wikipedia([{ title: 'A', text: 'Zug' }], (q) => q.includes(' OR '));
    expect(await searchWikipedia('Zug Mond')).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('lässt den Anhang samt Unterabschnitten weg', () => {
    const text = cleanArticle('Anfang\n\n== Teil ==\nText\n=== Tiefer ===\nMehr\n\n== Literatur ==\nBuch\n=== Alt ===\nBuch 2\n\n== Ende ==\nSchluss');
    expect(text).toContain('## Teil\nText');
    expect(text).toContain('### Tiefer');
    expect(text).not.toContain('Buch');
    expect(text).toContain('## Ende\nSchluss');
  });
});
