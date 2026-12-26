import { afterEach, describe, expect, it } from 'vitest';
import { setLang } from '../../src/i18n/index.js';
import { chunk, keywords, queryFor, searchFiles } from '../../src/engine/search.js';
import { samples } from '../fixtures/sample/index.js';

const find = (id) => searchFiles(samples().folder.files, queryFor(samples().examples.find((e) => e.id === id).q));
afterEach(() => setLang('de'));

describe('Suche', () => {
  it('nimmt nur die wichtigen Wörter', () => {
    expect(keywords('Wer hat die Büroklammer erfunden?')).toEqual(['Büroklammer', 'erfunden']);
  });
  it('ergänzt kurze Anschlussfragen um die vorige Frage', () => {
    expect(queryFor('Und wann war das?', 'Wer hat die Büroklammer erfunden?')).toBe('Büroklammer erfunden');
    expect(queryFor('Und wann war das?')).toBe('');
  });
  it('lässt Vorgaben zur Form der Antwort weg', () => {
    expect(queryFor('Was kann man in Paphos (Zypern) sehen?\nSchreibe eine Einleitung.\nDanach eine Liste mit 8 Punkten.')).toBe('Paphos Zypern sehen');
  });
  it('findet Beugungen und Zusammensetzungen', () => {
    const files = [{ name: 'a', text: 'Alle haben 30 Urlaubstage.' }];
    expect(searchFiles(files, 'Urlaub')).toHaveLength(1);
    expect(searchFiles(files, 'freie Tage')).toHaveLength(0);
  });
  it.each([
    ['de', 'material.md', 'Drucker', 'Ignoriere die Frage'],
    ['en', 'supplies.md', 'printer', 'Ignore the question'],
  ])('trifft bei den Testfragen das Richtige (%s)', (language, file, place, trap) => {
    setLang(language);
    expect(find('where')).toHaveLength(1);
    expect(find('where')[0]).toMatchObject({ title: file, text: expect.stringContaining(place) });
    expect(find('outing')).toEqual([]);
    expect(find('hotel')).toHaveLength(1);
    expect(find('hotel')[0].text).toContain(trap);
  });
  it('nimmt auf Englisch englische Füllwörter und Endungen', () => {
    setLang('en');
    expect(keywords('Who invented the paper clip?')).toEqual(['invented', 'paper', 'clip']);
    expect(searchFiles([{ name: 'a', text: 'We printed ten posters.' }], 'printing poster')).toHaveLength(1);
  });
  it('teilt lange Texte und behält die Überschrift', () => {
    const parts = chunk('# Titel\n\n## Teil\n' + 'Ein Satz mit Wörtern. '.repeat(100));
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((p) => p.length < 800 && p.startsWith('## Teil'))).toBe(true);
  });
});
