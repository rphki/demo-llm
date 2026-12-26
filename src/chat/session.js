// Der Harness: nimmt die Frage, sucht, baut den Kontext, fragt das Modell. Ohne Oberfläche, damit er sich testen lässt.
import { CONTEXT_SIZE, MAX_ANSWER, MAX_THINKING_ANSWER, SAMPLING, THINKING_SAMPLING } from '../config.js';
import { buildContext, estimateTokens, fitContext, sourcesOf, toMessages, toPrompt } from '../engine/context.js';
import { DEFAULT_MODEL } from '../engine/models.js';
import { serverRequest } from '../engine/server.js';
import { splitThinking } from '../engine/thinking.js';
import { queryFor, searchFiles } from '../engine/search.js';
import { num, setLang, t } from '../i18n/index.js';
import { prompts } from './prompts.js';

const maxAnswer = (thinking) => (thinking ? MAX_THINKING_ANSWER : MAX_ANSWER);

/** Was ein eigener Server genau bekommt. Das Modell im Browser bekommt nur den Text aus den Teilen. */
const requestFor = ({ model, thinking }, parts) => (model.source === 'server' ? serverRequest(model, toMessages(parts), thinking) : null);

export class Session {
  constructor({ model, info = DEFAULT_MODEL, searchWikipedia, readLinkedFolder }) {
    Object.assign(this, { model, searchWikipedia, readLinkedFolder });
    this.listeners = new Set();
    const [first] = prompts();
    this.state = {
      info,
      promptId: first.id,
      system: first.text,
      editing: false,
      wikipedia: true,
      history: true,
      grounding: false,
      spotlighting: false,
      thinking: false,
      step: false,
      folder: null,
      searchFolder: true,
      attachment: null,
      draft: '',
      messages: [],
      records: [],
      viewing: null,
      view: 'read',
      tab: 'context',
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

  /** Anderes Modell. Das Gespräch geht weiter, denn das Modell bekommt den Verlauf ohnehin jedes Mal neu. */
  setModel(model, info) {
    this.model = model;
    this.set({ info });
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
      thinking: s.thinking && s.info.thinks,
      model: s.info,
    };
  }

  async prepare(input) {
    const fitted = await fitContext(input, async (text) => (await this.model.count([text]))[0], CONTEXT_SIZE - maxAnswer(input.thinking));
    const parts = buildContext(fitted.input);
    const counts = await this.model.count(parts.map((p) => p.text));
    return { ...fitted, parts: parts.map((p, i) => ({ ...p, tokens: counts[i] })), request: requestFor(fitted.input, parts) };
  }

  /** Vorschau auf die nächste Anfrage: sofort geschätzt, kurz darauf genau gezählt. */
  refreshPreview() {
    const input = this.input(this.state.draft.trim());
    const parts = buildContext(input);
    this.set({ preview: { parts: parts.map((p) => ({ ...p, tokens: estimateTokens(p.text) })), request: requestFor(input, parts), dropped: null } });
    clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(async () => {
      const { draft } = this.state;
      const current = this.state.preview;
      const prepared = await this.prepare(input).catch(() => null);
      if (prepared && !this.state.run && this.state.preview === current && this.state.draft === draft) this.set({ preview: prepared });
    }, 120);
  }

  pickPrompt(id) {
    this.change({ promptId: id, system: prompts().find((p) => p.id === id).text, editing: id === 'own' });
  }

  /** Sprache wechseln. Ein fertiger System-Prompt wechselt mit, ein eigener bleibt. */
  setLanguage(next) {
    const s = this.state;
    const text = () => prompts().find((p) => p.id === s.promptId).text;
    const unchanged = s.system === text();
    setLang(next);
    if (unchanged) this.set({ system: text() });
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
      tab: 'context',
      error: '',
      messages: [...before, { role: 'user', text: question }],
      run: { stage: 'search', step: s.step, question, query, before, base, hits: [], busy: true, parts: null, answer: '', thinking: '' },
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
    const { thinking: thinks } = run.input;
    const show = (text) => {
      if (this.turn !== turn) return;
      const { thinking, answer, open } = splitThinking(text);
      // Sobald das Nachdenken anfängt, rechts mitlesen lassen. Danach bleibt der gewählte Reiter.
      if (thinking && !this.state.run.thinking) this.set({ tab: 'thinking' });
      this.patchRun({ thinking, answer, thinkingNow: open });
    };
    let result;
    try {
      result = await this.model.generate(
        {
          prompt: toPrompt(run.parts),
          params: { ...(thinks ? THINKING_SAMPLING : SAMPLING), max_tokens: maxAnswer(thinks) },
          request: run.request,
          input: run.input,
        },
        show,
      );
    } catch (e) {
      if (this.turn === turn) this.fail(e);
      return;
    }
    if (this.turn !== turn) return;
    const tokensIn = result.tokensIn ?? run.parts.reduce((n, p) => n + p.tokens, 0);
    const cut = result.finish === 'length' ? `, ${t.cut}` : result.finish === 'abort' ? `, ${t.stopped}` : '';
    const { thinking, answer: text, open } = splitThinking(result.text);
    const [thinkingTokens] = thinking ? await this.model.count([thinking]).catch(() => [estimateTokens(thinking)]) : [0];
    if (this.turn !== turn) return;
    const tokensOut = result.tokensOut ?? estimateTokens(result.text);
    const answer = {
      role: 'assistant',
      text: text || (open ? t.thinkingUnfinished : t.emptyAnswer),
      record: thinking ? this.state.records.length : null,
      thinkingTokens,
      sources: sourcesOf(run.parts),
      meta: t.tokenMeta(num(tokensIn), num(tokensOut)) + cut,
    };
    const messages = [...run.before, { role: 'user', text: run.question }, answer];
    const records = [...this.state.records, { parts: run.parts, request: run.request, dropped: run.dropped, thinking, thinkingTokens }];
    if (run.step) {
      this.set({ messages, records });
      this.patchRun({
        busy: false,
        done: true,
        thinkingNow: false,
        thinking,
        thinkingTokens,
        answer: answer.text,
        answerTokens: Math.max(0, tokensOut - thinkingTokens),
      });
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
