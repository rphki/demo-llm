import { describe, expect, it } from 'vitest';
import { lastSentence, splitThinking } from '../../src/engine/thinking.js';

describe('splitThinking', () => {
  it('trennt Nachdenken und Antwort', () => {
    expect(splitThinking('<think>\nErst rechnen.\n</think>\n\nVier.')).toEqual({ thinking: 'Erst rechnen.', answer: 'Vier.', open: false });
    expect(splitThinking('Erst rechnen.</think>Vier.')).toEqual({ thinking: 'Erst rechnen.', answer: 'Vier.', open: false });
    expect(splitThinking('Vier.')).toEqual({ thinking: '', answer: 'Vier.', open: false });
    expect(splitThinking('')).toEqual({ thinking: '', answer: '', open: false });
  });
  it('zeigt beim Schreiben nie ein halbes Steuerzeichen als Antwort', () => {
    const text = '<think>\nErst rechnen.\n</think>\n\nVier.';
    for (let i = 1; i <= text.length; i++) expect(splitThinking(text.slice(0, i)).answer).not.toContain('<');
    expect(splitThinking('<think>\nErst')).toEqual({ thinking: 'Erst', answer: '', open: true });
  });
});

describe('lastSentence', () => {
  it('nimmt den letzten fertigen Satz', () => {
    expect(lastSentence('Erst')).toBe('Erst');
    expect(lastSentence('Eins ist fertig. Zwei noch')).toBe('Eins ist fertig.');
    expect(lastSentence('Eins.\n\nZwei. ')).toBe('Zwei.');
  });
});
