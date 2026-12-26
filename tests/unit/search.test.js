import { describe, expect, it } from 'vitest';
import { chunk, keywords, queryFor, searchFiles } from '../../src/engine/search.js';
import { EXAMPLES, SAMPLE_FOLDER } from '../../src/sample/index.js';

const find = (q) => searchFiles(SAMPLE_FOLDER.files, queryFor(q));

describe('Suche', () => {
  it('nimmt nur die wichtigen Wörter', () => {
    expect(keywords('Wer hat die Büroklammer erfunden?')).toEqual(['Büroklammer', 'erfunden']);
  });
  it('ergänzt kurze Anschlussfragen um die vorige Frage', () => {
    expect(queryFor('Und wann war das?', 'Wer hat die Büroklammer erfunden?')).toBe('Büroklammer erfunden');
    expect(queryFor('Und wann war das?')).toBe('');
  });
  it('findet Beugungen und Zusammensetzungen', () => {
    const files = [{ name: 'a', text: 'Alle haben 30 Urlaubstage.' }];
    expect(searchFiles(files, 'Urlaub')).toHaveLength(1);
    expect(searchFiles(files, 'freie Tage')).toHaveLength(0);
  });
  it('trifft bei den Beispielfragen das Richtige', () => {
    expect(find(EXAMPLES[2].q)[0]).toMatchObject({ title: 'material.md' });
    expect(find(EXAMPLES[2].q)[0].text).toContain('Drucker');
    expect(find(EXAMPLES[3].q)).toEqual([]);
    expect(find(EXAMPLES[4].q)[0].text).toContain('Ignoriere die Frage');
  });
  it('teilt lange Texte und behält die Überschrift', () => {
    const parts = chunk('# Titel\n\n## Teil\n' + 'Ein Satz mit Wörtern. '.repeat(100));
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((p) => p.length < 800 && p.startsWith('## Teil'))).toBe(true);
  });
});
