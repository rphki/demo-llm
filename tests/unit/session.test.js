import { afterEach, describe, expect, it, vi } from 'vitest';
import { Session } from '../../src/chat/session.js';
import { isMobile } from '../../src/engine/device.js';
import { setLang, t } from '../../src/i18n/index.js';
import { createTestModel, testWikipedia } from '../fixtures/model.js';
import { prepare, samples } from '../fixtures/sample/index.js';

const EXAMPLES = samples().examples;
afterEach(() => setLang('de'));

function start(over = {}) {
  const model = createTestModel({ delay: 0 });
  vi.spyOn(model, 'generate');
  const session = new Session({ model, wikipedia: testWikipedia, ...over });
  const ask = async (example, more) => {
    prepare(session, example);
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
  it('fragt mit Grounding das Modell nicht, wenn nichts gefunden wurde', async () => {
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
    prepare(session, EXAMPLES[2]);
    session.change({ step: true });
    await session.send();
    expect(session.state.run).toMatchObject({ stage: 'search', busy: false, docsQuery: 'Büroklammern' });
    await session.retry('Papier');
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
    const { session, ask } = start({ wikipedia: { find: () => Promise.reject(new Error('offline')) } });
    expect((await ask(EXAMPLES[0])).text).toContain('Vaaler');
    expect(session.state.error).toContain('Wikipedia');
  });
  it('legt die Frage nach einem Fehler zurück ins Eingabefeld', async () => {
    const { session, model, ask } = start();
    model.generate.mockRejectedValueOnce(new Error('Gerät verloren'));
    await ask(EXAMPLES[2]);
    expect(session.state).toMatchObject({ draft: EXAMPLES[2].q, messages: [], run: null, error: 'Gerät verloren' });
  });
  it('startet leer, ohne Ordner und Dokument', () => {
    expect(start().session.state).toMatchObject({ folder: null, attachment: null, draft: '', step: false });
  });
  it('wechselt mit der Sprache den fertigen System-Prompt, aber nichts Eigenes', () => {
    const { session } = start();
    session.setLanguage('en');
    expect(session.state.system).toContain('You are');
    const own = { draft: 'My question', system: 'Be kind.', attachment: { name: 'a.txt', text: 'a' }, folder: { name: 'mine', files: [] } };
    session.change(own);
    session.setLanguage('de');
    expect(session.state).toMatchObject(own);
  });
  it('zeigt das Nachdenken getrennt und lässt es aus dem Verlauf', async () => {
    const { session, ask } = start();
    const answer = await ask(EXAMPLES[2], { thinking: true });
    expect(answer.text).not.toContain('think');
    expect(answer).toMatchObject({ record: 0, thinkingTokens: expect.any(Number) });
    expect(session.state.tab).toBe('thinking');
    expect(session.state.records[0].thinking).toContain('Die Frage ist kurz.');
    await ask(EXAMPLES[2], { thinking: false });
    expect(session.state.tab).toBe('context');
    const prompt = session.state.records[1].parts.map((p) => p.text).join('');
    expect(prompt).not.toContain('Die Frage ist kurz.');
  });
  it('sagt, wenn das Nachdenken zu lang war', async () => {
    const { model, ask } = start();
    model.generate.mockResolvedValueOnce({ text: '<think>\nHm', tokensIn: 1, tokensOut: 9, finish: 'length' });
    expect((await ask(EXAMPLES[2], { thinking: true })).text).toBe(t.thinkingUnfinished);
  });
  it('behält das Gespräch beim Wechsel auf einen eigenen Server', async () => {
    const { session, ask } = start();
    await ask(EXAMPLES[2]);
    const next = createTestModel({ delay: 0 });
    vi.spyOn(next, 'generate');
    session.setModel(next, { id: 'm', name: 'm', source: 'server', format: 'messages', url: 'http://x', thinks: false });
    await ask(EXAMPLES[2], { thinking: true });
    const { request } = next.generate.mock.calls[0][0];
    expect(request.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(session.state.records[1].request).toBe(request);
    expect(session.state.records[1].thinking).toBe('');
  });
  describe('agentische Suche', () => {
    const article = (n) => ({ kind: 'hits', title: `Artikel ${n}`, href: `https://x/${n}`, preview: `Anfang ${n}`, text: `Das ist der Text ${n}.` });
    /** Das Modell sagt der Reihe nach diese Zeilen, danach antwortet es normal. */
    const agent = (lines, find = async (query) => (query === 'nichts' ? [] : [article(query)])) => {
      const wikipedia = { find: vi.fn(find), read: vi.fn(async (found) => found) };
      const all = start({ wikipedia });
      lines.forEach((text) => all.model.generate.mockResolvedValueOnce({ text }));
      return { ...all, queries: () => wikipedia.find.mock.calls.map(([q]) => q), read: () => wikipedia.read.mock.calls.map(([found]) => found.map((a) => a.title)) };
    };
    const agentic = { wikipedia: 'agentic' };
    const ten = async () => Array.from({ length: 10 }, (_, i) => article(i + 1));

    it('hört auf, sobald das Modell einen echten Satz als Beleg nennt', async () => {
      const { session, model, ask, queries } = agent(['Suchwörter: Kanzler 2026', '„Das ist der Text Kanzler 2026.“']);
      await ask(EXAMPLES[0], agentic);
      expect(queries()).toEqual(['Kanzler 2026']);
      expect(session.state.records[0].rounds).toMatchObject([{ by: 'model', verdict: { enough: true, evidence: 'Das ist der Text Kanzler 2026.' } }]);
      const [first, second] = model.generate.mock.calls.map(([c]) => c.prompt);
      expect(first).toContain(EXAMPLES[0].q);
      expect(first).toContain(String(new Date().getFullYear()));
      expect(second).toContain('Das ist der Text Kanzler 2026.');
    });
    it('liest nur die Artikel, die das Modell auswählt', async () => {
      const { model, ask, read } = agent(['eins', '7, 2 und 99', 'Das ist der Text 2.'], ten);
      await ask(EXAMPLES[0], agentic);
      expect(read()).toEqual([['Artikel 7', 'Artikel 2']]);
      expect(model.generate.mock.calls[1][0].prompt).toContain('10. Artikel 10: Anfang 10');
    });
    it('liest ohne brauchbare Auswahl die ersten drei, in der nächsten Runde nur Neues', async () => {
      const { session, ask, read } = agent(['eins', 'keine Ahnung', 'NEIN', 'zwei', '1', 'Das ist der Text 4.'], ten);
      await ask(EXAMPLES[0], agentic);
      expect(read()).toEqual([['Artikel 1', 'Artikel 2', 'Artikel 3'], ['Artikel 4']]);
      const { parts } = session.state.records[0];
      expect(parts.filter((p) => p.kind === 'hits').map((p) => p.name)).toEqual(['Artikel 4', 'Artikel 1', 'Artikel 2', 'Artikel 3']);
    });
    it('stellt die Fundstelle mit dem Beleg nach vorn', async () => {
      const { session, ask } = agent(['eins', '1 2 3', 'Das ist der Text 3.'], ten);
      await ask(EXAMPLES[0], agentic);
      expect(session.state.records[0].parts.find((p) => p.kind === 'hits').name).toBe('Artikel 3');
    });
    it('sucht nach Nein oder einem erfundenen Satz weiter, höchstens dreimal', async () => {
      const { session, model, ask, queries } = agent(['eins', 'NEIN', 'zwei', 'Diesen Satz gibt es gar nicht.', 'drei']);
      await ask(EXAMPLES[0], agentic);
      expect(queries()).toEqual(['eins', 'zwei', 'drei']);
      expect(model.generate).toHaveBeenCalledTimes(6);
      const { rounds, parts } = session.state.records[0];
      expect(rounds).toMatchObject([
        { verdict: { refused: true } },
        { verdict: { refused: false, enough: false }, asked: { text: 'zwei' } },
        { verdict: { last: true } },
      ]);
      expect(parts.filter((p) => p.kind === 'hits').map((p) => p.name)).toEqual(['Artikel drei', 'Artikel zwei', 'Artikel eins']);
    });
    it('fragt ohne Treffer gleich nach anderen Wörtern und hört bei Wiederholungen auf', async () => {
      const { session, ask, queries } = agent(['nichts', 'zwei', 'NEIN', 'nichts']);
      await ask(EXAMPLES[0], agentic);
      expect(queries()).toEqual(['nichts', 'zwei']);
      expect(session.state.records[0].rounds[1].verdict).toMatchObject({ enough: false, next: '' });
    });
    it('sucht mit den Wörtern der Frage, wenn dem Modell nichts einfällt', async () => {
      const { ask, queries } = agent(['', 'Das ist der Text Büroklammer erfunden.']);
      await ask(EXAMPLES[0], agentic);
      expect(queries()).toEqual(['Büroklammer erfunden']);
    });
    it('hält im Schrittmodus nach jeder Runde und prüft geänderte Wörter neu', async () => {
      const { session, queries } = agent(['eins', 'NEIN', 'zwei', 'NEIN', 'vier', 'Das ist der Text vier.']);
      prepare(session, EXAMPLES[0]);
      session.change({ ...agentic, step: true });
      await session.send();
      expect(session.nextWords).toBe('zwei');
      await session.retry('drei');
      expect(session.state.run.rounds).toMatchObject([{ query: 'drei', by: 'you' }]);
      session.next();
      await vi.waitFor(() => expect(session.state.run.rounds[1]?.verdict).toBeTruthy());
      expect(queries()).toEqual(['eins', 'drei', 'vier']);
      await vi.waitFor(() => expect(session.state.run.busy).toBe(false));
      session.next();
      await vi.waitFor(() => expect(session.state.run.stage).toBe('context'));
    });
    it('lässt sich mitten in der Suche anhalten', async () => {
      const { session, model } = start();
      let end;
      model.generate.mockReturnValueOnce(new Promise((resolve) => (end = resolve)));
      vi.spyOn(model, 'stop').mockImplementation(() => end({ text: 'Büro' }));
      prepare(session, EXAMPLES[0]);
      session.change(agentic);
      const sending = session.send();
      await vi.waitFor(() => expect(end).toBeDefined());
      session.stop();
      await sending;
      expect(model.stop).toHaveBeenCalled();
      expect(session.state).toMatchObject({ run: null, messages: [], draft: EXAMPLES[0].q, error: '' });
    });
  });
  it('nennt das Datum und den Vorrang der Quellen nur mit Wikipedia', async () => {
    const { session, ask } = start();
    await ask(EXAMPLES[0]);
    await ask(EXAMPLES[2]);
    const rules = session.state.records.map((r) => r.parts.filter((p) => p.kind === 'guard').map((p) => p.title));
    expect(rules).toEqual([[t.rules.today[0], t.rules.sources[0]], []]);
  });
  it('ein neuer Chat verwirft die laufende Anfrage', async () => {
    const { session } = start();
    prepare(session, EXAMPLES[0]);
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
