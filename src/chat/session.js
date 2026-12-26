// Der Harness: nimmt die Frage, sucht, baut den Kontext, fragt das Modell. Ohne Oberfläche, damit er sich testen lässt.
import { buildContext, estimateTokens, fitContext, toPrompt } from '../engine/context.js';
import { queryFor, searchFiles } from '../engine/search.js';
import { num, setLang, t } from '../i18n/index.js';
import { samples } from '../sample/index.js';

export class Session {
  constructor({ model, searchWikipedia, readLinkedFolder }) {
    Object.assign(this, { model, searchWikipedia, readLinkedFolder });
    this.listeners = new Set();
    const { prompts, folder } = samples();
    this.state = {
      promptId: prompts[0].id,
      system: prompts[0].text,
      editing: false,
      wikipedia: true,
      history: true,
      grounding: false,
      spotlighting: false,
      step: true,
      folder,
      searchFolder: true,
      attachment: null,
      draft: '',
      messages: [],
      records: [],
      viewing: null,
      view: 'read',
      preview: null,
      run: null,
      error: '',
    };
    this.refreshPreview();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  set(patch) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  /** Einstellung ändern. Während eine Anfrage läuft, bleibt alles, wie es ist. */
  change(patch) {
    if (this.state.run) return;
    this.set({ viewing: null, error: '', ...patch });
    this.refreshPreview();
  }

  get hasSearch() {
    const s = this.state;
    return s.wikipedia || (s.searchFolder && !!s.folder);
  }

  /** Zutaten für den Kontext aus den aktuellen Einstellungen. */
  input(question, hits = []) {
    const s = this.state;
    return {
      question,
      hits,
      system: s.system,
      attachment: s.attachment,
      history: s.history ? s.messages : [],
      grounding: s.grounding,
      spotlighting: s.spotlighting,
    };
  }

  async prepare(input) {
    const fitted = await fitContext(input, async (text) => (await this.model.count([text]))[0]);
    const parts = buildContext(fitted.input);
    const counts = await this.model.count(parts.map((p) => p.text));
    return { ...fitted, parts: parts.map((p, i) => ({ ...p, tokens: counts[i] })) };
  }

  /** Vorschau auf die nächste Anfrage: sofort geschätzt, kurz darauf genau gezählt. */
  refreshPreview() {
    const input = this.input(this.state.draft.trim());
    this.set({ preview: { parts: buildContext(input).map((p) => ({ ...p, tokens: estimateTokens(p.text) })), dropped: null } });
    clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(async () => {
      const { draft } = this.state;
      const current = this.state.preview;
      const prepared = await this.prepare(input).catch(() => null);
      if (prepared && !this.state.run && this.state.preview === current && this.state.draft === draft) this.set({ preview: prepared });
    }, 120);
  }

  pickPrompt(id) {
    this.change({ promptId: id, system: samples().prompts.find((p) => p.id === id).text, editing: id === 'own' });
  }

  pickExample({ q, set, attach }) {
    const folder = set.searchFolder && !this.state.folder ? { folder: samples().folder } : {};
    this.change({ ...folder, ...set, draft: q, ...(attach && !this.state.attachment ? { attachment: samples().document } : {}) });
  }

  /** Sprache wechseln. Beispiele wechseln mit, Eigenes bleibt, wie es ist. */
  setLanguage(next) {
    const s = this.state;
    const from = samples();
    setLang(next);
    const to = samples();
    const prompt = (list) => list.prompts.find((p) => p.id === s.promptId).text;
    this.set({
      system: s.system === prompt(from) ? prompt(to) : s.system,
      folder: s.folder?.sample ? to.folder : s.folder,
      attachment: s.attachment === from.document ? to.document : s.attachment,
      draft: to.examples[from.examples.findIndex((e) => e.q === s.draft)]?.q ?? s.draft,
    });
    if (!s.run) this.refreshPreview();
  }

  reset() {
    if (this.state.run?.stage === 'answer') this.model.stop();
    this.turn = null;
    this.set({ run: null });
    this.change({ messages: [], records: [], draft: '' });
  }

  // Eine Anfrage: erst suchen, dann den Kontext zusammenstellen, dann das Modell fragen.
  // Im Schrittmodus wartet jeder Übergang auf next().

  async send() {
    const s = this.state;
    const question = s.draft.trim();
    if (!question || s.run) return;
    const turn = (this.turn = {});
    const before = s.messages;
    const previous = s.history ? before.findLast((m) => m.role === 'user')?.text : '';
    const query = this.hasSearch ? queryFor(question, previous) : '';
    // Die Zutaten werden vor dem Eintragen der Frage gesammelt, sonst stünde sie auch im Verlauf.
    const base = this.input(question);
    this.set({
      draft: '',
      viewing: null,
      error: '',
      messages: [...before, { role: 'user', text: question }],
      run: { stage: 'search', step: s.step, question, query, before, base, hits: [], busy: true, parts: null, answer: '' },
    });
    if (this.hasSearch) await this.search(query, turn);
    if (this.turn !== turn) return;
    if (!s.step || !this.hasSearch) await this.toContext(turn);
  }

  patchRun(patch) {
    this.set({ run: { ...this.state.run, ...patch } });
  }

  async search(query, turn = this.turn) {
    const s = this.state;
    const searchId = (this.searchId = {});
    this.patchRun({ query, busy: true });
    const problems = [];
    const guarded = (promise, message) => promise.catch(() => (problems.push(message), []));
    const [wiki, docs] = await Promise.all([
      s.wikipedia ? guarded(this.searchWikipedia(query), t.wikipediaDown) : [],
      s.folder && s.searchFolder ? guarded(this.searchFolder(query), t.folderDown) : [],
    ]);
    if (this.turn !== turn || this.searchId !== searchId || this.state.run?.stage !== 'search') return;
    this.set({ error: problems.join(' ') });
    this.patchRun({ hits: [...wiki, ...docs], busy: false });
  }

  async searchFolder(query) {
    let { folder } = this.state;
    if (folder.handle) {
      folder = await this.readLinkedFolder(folder.handle);
      this.set({ folder });
    }
    return searchFiles(folder.files, query);
  }

  typeQuery(query) {
    this.patchRun({ query, busy: true });
    clearTimeout(this.queryTimer);
    this.queryTimer = setTimeout(() => this.state.run?.stage === 'search' && this.search(query), 350);
  }

  /** Grounding: Ohne jede Quelle antwortet der Harness selbst und fragt das Modell nicht. */
  get withoutSource() {
    const { run, grounding, attachment } = this.state;
    return !!run && grounding && !run.hits.length && !attachment;
  }

  async toContext(turn = this.turn) {
    clearTimeout(this.queryTimer);
    const { run } = this.state;
    if (this.withoutSource) {
      this.finish([
        { role: 'user', text: run.question },
        { role: 'assistant', fromHarness: true, text: t.noSource, meta: t.fromHarness },
      ]);
      return;
    }
    this.patchRun({ stage: 'context', busy: true });
    let prepared;
    try {
      prepared = await this.prepare({ ...run.base, hits: run.hits });
    } catch (e) {
      if (this.turn === turn) this.fail(e);
      return;
    }
    if (this.turn !== turn) return;
    if (!prepared.fits) return this.fail(new Error(t.tooLong));
    this.patchRun({ ...prepared, busy: false });
    if (!run.step) await this.toAnswer(turn);
  }

  async toAnswer(turn = this.turn) {
    const { run } = this.state;
    this.patchRun({ stage: 'answer', busy: true });
    let result;
    try {
      result = await this.model.generate({ prompt: toPrompt(run.parts), input: run.input }, (answer) => this.turn === turn && this.patchRun({ answer }));
    } catch (e) {
      if (this.turn === turn) this.fail(e);
      return;
    }
    if (this.turn !== turn) return;
    const tokensIn = result.tokensIn ?? run.parts.reduce((n, p) => n + p.tokens, 0);
    const cut = result.finish === 'length' ? `, ${t.cut}` : result.finish === 'abort' ? `, ${t.stopped}` : '';
    const answer = {
      role: 'assistant',
      text: result.text || t.emptyAnswer,
      meta: t.tokenMeta(num(tokensIn), num(result.tokensOut ?? estimateTokens(result.text))) + cut,
    };
    const messages = [...run.before, { role: 'user', text: run.question }, answer];
    const records = [...this.state.records, { parts: run.parts, dropped: run.dropped }];
    if (run.step) {
      this.set({ messages, records });
      this.patchRun({ busy: false, done: true, answer: answer.text, answerTokens: result.tokensOut ?? estimateTokens(result.text) });
    } else {
      this.set({ messages, records, run: null, viewing: records.length - 1 });
      this.refreshPreview();
    }
  }

  next() {
    const { run } = this.state;
    if (!run || run.busy) return;
    if (run.stage === 'search') this.toContext();
    else if (run.stage === 'context') this.toAnswer();
    else {
      this.set({ run: null, viewing: this.state.records.length - 1 });
      this.refreshPreview();
    }
  }

  stop() {
    this.model.stop();
  }

  finish(added) {
    this.set({ messages: [...this.state.run.before, ...added], run: null });
    this.refreshPreview();
  }

  /** Bei einem Fehler steht die Frage wieder im Eingabefeld. */
  fail(error) {
    const { run } = this.state;
    this.set({ messages: run.before, draft: run.question, run: null, error: error.message });
    this.refreshPreview();
  }
}
