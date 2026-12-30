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
    expect(answer).toMatchObject({ thinkingTokens: expect.any(Number) });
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
    const article = (n, named = false) => ({ kind: 'hits', title: `Artikel ${n}`, href: `https://x/${n}`, preview: `Anfang ${n}`, text: `Text ${n}.`, named });
    /** Das Modell sagt der Reihe nach diese Zeilen, danach antwortet es normal. */
    const agent = (lines, find = async (query) => (query === 'nichts' ? [] : [article(query)])) => {
      const wikipedia = { find: vi.fn(find), read: vi.fn(async (found) => found) };
      const all = start({ wikipedia });
      lines.forEach((text) => all.model.generate.mockResolvedValueOnce({ text }));
      const context = () => all.session.state.records[0].parts.filter((p) => p.kind === 'hits').map((p) => p.name);
      return {
        ...all,
        context,
        queries: () => wikipedia.find.mock.calls.map(([q]) => q),
        read: () => wikipedia.read.mock.calls.map(([found]) => found.map((a) => a.title)),
      };
    };
    const agentic = { wikipedia: 'agentic' };
    const ten = async () => Array.from({ length: 10 }, (_, i) => article(i + 1));

    it('liest den genannten Artikel ohne weitere Prüfung und gibt den Anfang der Antwort vor', async () => {
      const { model, ask, queries, context } = agent(['Kanzler"'], async (q) => [article(q, true)]);
      await ask(EXAMPLES[0], agentic);
      expect(queries()).toEqual(['Kanzler']);
      expect(context()).toEqual(['Artikel Kanzler']);
      expect(model.generate).toHaveBeenCalledTimes(2);
      const { prompt } = model.generate.mock.calls[0][0];
      expect(prompt).toContain(EXAMPLES[0].q);
      expect(prompt).toContain(String(new Date().getFullYear()));
      expect(prompt.endsWith('hat den Titel "')).toBe(true);
    });
    it('liest den genannten und die ausgewählten Artikel und sortiert Unpassendes aus', async () => {
      const { session, model, ask, read, context } = agent(['eins', '7, 2 und 99', 'NEIN', 'JA'], async () => [article(0, true), ...(await ten()).slice(1)]);
      await ask(EXAMPLES[0], agentic);
      expect(read()).toEqual([['Artikel 0', 'Artikel 7', 'Artikel 2']]);
      expect(model.generate.mock.calls[1][0].prompt).toContain('10. Artikel 10: Anfang 10');
      expect(context()).toEqual(['Artikel 0', 'Artikel 2']);
      expect(session.state.records[0].rounds[0].rejected.map((s) => s.title)).toEqual(['Artikel 7']);
    });
    it('sucht einen anderen Artikel, wenn nichts passt, und liest nur Neues', async () => {
      const { ask, read, queries, context } = agent(['eins', '0', 'NEIN', 'NEIN', 'NEIN', 'zwei', '1', 'JA'], ten);
      await ask(EXAMPLES[0], agentic);
      expect(queries()).toEqual(['eins', 'zwei']);
      expect(read()).toEqual([['Artikel 1', 'Artikel 2', 'Artikel 3'], ['Artikel 4']]);
      expect(context()).toEqual(['Artikel 4']);
    });
    it('hört nach drei Runden auf und nimmt dann keine Quelle', async () => {
      const { session, ask, queries, context } = agent(['eins', 'NEIN', 'zwei', 'NEIN', 'drei', 'NEIN']);
      const answer = await ask(EXAMPLES[0], agentic);
      expect(queries()).toEqual(['eins', 'zwei', 'drei']);
      expect(context()).toEqual([]);
      expect(answer).toMatchObject({ sources: [], note: t.withoutHits });
      expect(session.state.records[0].rounds[2].verdict.last).toBe(true);
    });
    it('nimmt bei Wiederholungen die Wörter der Frage und hört dann auf', async () => {
      const { session, ask, queries } = agent(['nichts', 'Nichts', 'NEIN', 'nichts']);
      await ask(EXAMPLES[0], agentic);
      expect(queries()).toEqual(['nichts', 'Büroklammer erfunden']);
      expect(session.state.records[0].rounds).toMatchObject([{ by: 'model' }, { by: 'app', verdict: { next: '' } }]);
    });
    it('hält im Schrittmodus nach jeder Runde und prüft geänderte Wörter neu', async () => {
      const { session, queries } = agent(['eins', 'NEIN', 'zwei', 'NEIN', 'vier', 'JA']);
      prepare(session, EXAMPLES[0]);
      session.change({ ...agentic, step: true });
      await session.send();
      expect(session.nextWords).toBe('zwei');
      await session.retry('drei');
      expect(session.state.run.rounds).toMatchObject([{ query: 'drei', by: 'you' }]);
      session.next();
      await vi.waitFor(() => expect(session.state.run.rounds[1]?.hits).toHaveLength(1));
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
    expect(rules).toEqual([[t.rules.today.title, t.rules.sources.title], []]);
  });
  describe('neu generieren', () => {
    const texts = (session) => session.state.messages.map((m) => m.text);
    it('ersetzt nur die eine Antwort, mit den Einstellungen von jetzt', async () => {
      const { session, ask } = start();
      await ask(EXAMPLES[2], { searchFolder: false });
      const wrong = session.state.messages[1].text;
      await ask(EXAMPLES[3]);
      const [, , ...later] = texts(session);
      session.change({ searchFolder: true, draft: 'angefangen' });
      await session.regenerate(0);
      expect(session.state.messages[1].text).toContain('zweiten Fach');
      expect(session.state.messages[1].text).not.toBe(wrong);
      expect(texts(session).slice(2)).toEqual(later);
      expect(session.state).toMatchObject({ viewing: 0, draft: 'angefangen', run: null });
      expect(session.state.records).toHaveLength(2);
      const { parts } = session.state.records[0];
      expect(parts.some((p) => p.kind === 'docs')).toBe(true);
      expect(parts.some((p) => p.kind === 'hist')).toBe(false);
    });
    it('hält die Liste der Anfragen passend, wenn der Harness antwortet', async () => {
      const { session, ask } = start();
      await ask(EXAMPLES[3]);
      await ask(EXAMPLES[2]);
      const second = session.state.records[1];
      session.change({ grounding: true });
      await session.regenerate(0);
      expect(session.state.messages[1].fromHarness).toBe(true);
      expect(session.state.records).toEqual([second]);
      session.change({ grounding: false });
      await session.regenerate(0);
      expect(session.state.records).toHaveLength(2);
      expect(session.state.records[1]).toBe(second);
      expect(session.recordOf(3)).toBe(1);
    });
    it('behält bei einem Fehler die alte Antwort', async () => {
      const { session, model, ask } = start();
      await ask(EXAMPLES[2]);
      const before = texts(session);
      model.generate.mockRejectedValueOnce(new Error('Gerät verloren'));
      await session.regenerate(0);
      expect(texts(session)).toEqual(before);
      expect(session.state).toMatchObject({ draft: '', run: null, error: 'Gerät verloren' });
      expect(session.state.records).toHaveLength(1);
    });
  });
  describe('when the graphics chip gets lost', () => {
    const lost = () => Object.assign(new Error('GPU device lost'), { name: 'DeviceLostError' });
    it.each(['count', 'generate'])('restarts the model once and answers (%s)', async (task) => {
      const { session, model } = start();
      prepare(session, EXAMPLES[0]);
      await session.send();
      const restart = vi.spyOn(model, 'restart');
      vi.spyOn(model, task).mockRejectedValueOnce(lost());
      prepare(session, EXAMPLES[1]);
      await session.send();
      expect(restart).toHaveBeenCalledOnce();
      expect(session.state).toMatchObject({ error: '', run: null });
      expect(session.state.messages.at(-1).text).toContain('1890');
    });
    it('gives up after the second loss, keeps the question and suggests a smaller model', async () => {
      const { session, model } = start();
      const restart = vi.spyOn(model, 'restart');
      model.generate.mockRejectedValueOnce(lost()).mockRejectedValueOnce(lost());
      prepare(session, EXAMPLES[0]);
      await session.send();
      expect(restart).toHaveBeenCalledOnce();
      expect(session.state).toMatchObject({ run: null, messages: [], draft: EXAMPLES[0].q, error: t.errorLost('Llama 3.2 1B') });
      model.generate.mockRejectedValueOnce(lost());
      await session.send();
      expect(restart).toHaveBeenCalledTimes(2);
      expect(session.state).toMatchObject({ error: '', run: null });
      expect(session.state.messages).toHaveLength(2);
    });
    it('can be stopped while the model restarts', async () => {
      const { session, model } = start();
      let restarted;
      model.restart = () => new Promise((resolve) => (restarted = resolve));
      model.generate.mockRejectedValueOnce(lost());
      prepare(session, EXAMPLES[0]);
      const sending = session.send();
      await vi.waitFor(() => expect(session.state.run?.restarting).toBe(true));
      session.stop();
      expect(session.state).toMatchObject({ run: null, error: '', draft: EXAMPLES[0].q });
      restarted();
      await sending;
      expect(model.generate).toHaveBeenCalledOnce();
      expect(session.state.run).toBeNull();
    });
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
