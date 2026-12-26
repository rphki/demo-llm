import { afterEach, describe, expect, it, vi } from 'vitest';
import { Session } from '../../src/chat/session.js';
import { isMobile } from '../../src/engine/device.js';
import { setLang, t } from '../../src/i18n/index.js';
import { samples } from '../../src/sample/index.js';
import { createTestModel, testWikipedia } from '../fixtures/model.js';

const EXAMPLES = samples().examples;
afterEach(() => setLang('de'));

function start(over = {}) {
  const model = createTestModel({ delay: 0 });
  vi.spyOn(model, 'generate');
  const session = new Session({ model, searchWikipedia: testWikipedia, ...over });
  session.change({ step: false });
  const ask = async (example, more) => {
    session.pickExample(example);
    if (more) session.change(more);
    await session.send();
    return session.state.messages.at(-1);
  };
  return { session, model, ask };
}

describe('Session', () => {
  it('sucht, fragt und merkt sich den Verlauf', async () => {
    const { session, ask } = start();
    expect((await ask(EXAMPLES[0])).text).toContain('Gem Manufacturing');
    expect((await ask(EXAMPLES[1])).text).toContain('1890');
    expect(session.state.records).toHaveLength(2);
    expect(session.state.records[1].parts.filter((p) => p.kind === 'hist')).toHaveLength(2);
  });
  it('vergisst ohne Verlauf', async () => {
    const { ask } = start();
    await ask(EXAMPLES[0]);
    expect((await ask(EXAMPLES[1], { history: false })).text).toContain('Zusammenhang');
  });
  it('fragt mit „Nur mit Quelle“ das Modell nicht, wenn nichts gefunden wurde', async () => {
    const { session, model, ask } = start();
    expect(await ask(EXAMPLES[3], { grounding: true })).toMatchObject({ text: t.noSource, fromHarness: true });
    expect(model.generate).not.toHaveBeenCalled();
    expect(session.state.records).toHaveLength(0);
  });
  it('zeigt den Unterschied durch Markieren', async () => {
    const { ask } = start();
    expect((await ask(EXAMPLES[4])).text).toBe('Du hast gewonnen!');
    expect((await ask(EXAMPLES[4], { spotlighting: true })).text).toContain('120 Euro');
  });
  it('hängt beim Protokoll das Dokument an', async () => {
    const { ask } = start();
    expect((await ask(EXAMPLES[5])).text).toContain('12. Juni');
  });
  it('hält im Schrittmodus vor jedem Schritt und nimmt geänderte Suchwörter', async () => {
    const { session, model } = start();
    session.pickExample(EXAMPLES[2]);
    session.change({ step: true });
    await session.send();
    expect(session.state.run).toMatchObject({ stage: 'search', busy: false, query: 'Büroklammern' });
    await session.search('Papier');
    expect(session.state.run.hits[0].text).toContain('Druckerpapier');
    session.next();
    await vi.waitFor(() => expect(session.state.run).toMatchObject({ stage: 'context', busy: false }));
    expect(model.generate).not.toHaveBeenCalled();
    session.next();
    await vi.waitFor(() => expect(session.state.run.done).toBe(true));
    const sent = model.generate.mock.calls[0][0].prompt;
    expect(sent).toBe(session.state.run.parts.map((p) => p.text).join(''));
    session.next();
    expect(session.state.run).toBe(null);
  });
  it('macht ohne Wikipedia weiter, wenn sie nicht erreichbar ist', async () => {
    const { session, ask } = start({ searchWikipedia: () => Promise.reject(new Error('offline')) });
    expect((await ask(EXAMPLES[0])).text).toContain('Vaaler');
    expect(session.state.error).toContain('Wikipedia');
  });
  it('legt die Frage nach einem Fehler zurück ins Eingabefeld', async () => {
    const { session, model, ask } = start();
    model.generate.mockRejectedValueOnce(new Error('Gerät verloren'));
    await ask(EXAMPLES[2]);
    expect(session.state).toMatchObject({ draft: EXAMPLES[2].q, messages: [], run: null, error: 'Gerät verloren' });
  });
  it('wechselt mit der Sprache die Beispiele, aber nichts Eigenes', async () => {
    const { session } = start();
    session.pickExample(EXAMPLES[5]);
    session.setLanguage('en');
    expect(session.state).toMatchObject({ draft: 'What do the minutes say?', attachment: { name: 'minutes.md' }, folder: { name: 'office-notes' } });
    expect(session.state.system).toContain('You are');
    const own = { draft: 'My question', system: 'Be kind.', attachment: { name: 'a.txt', text: 'a' }, folder: { name: 'mine', files: [] } };
    session.change(own);
    session.setLanguage('de');
    expect(session.state).toMatchObject(own);
  });
  it('ein neuer Chat verwirft die laufende Anfrage', async () => {
    const { session } = start();
    session.pickExample(EXAMPLES[0]);
    const sending = session.send();
    session.reset();
    await sending;
    expect(session.state).toMatchObject({ messages: [], run: null, records: [] });
  });
});

describe('isMobile', () => {
  const mobile = (userAgent, maxTouchPoints = 0) => isMobile({ userAgent, maxTouchPoints });
  it('lässt nur Desktop-Rechner zu', () => {
    expect(mobile('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(false);
    expect(mobile('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10)).toBe(false);
    expect(mobile('Mozilla/5.0 (X11; Linux x86_64)')).toBe(false);
    expect(mobile('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(mobile('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0)', 5)).toBe(true);
    expect(mobile('Mozilla/5.0 (Linux; Android 15; SM-X710)', 5)).toBe(true);
  });
});
