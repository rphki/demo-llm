// Der Harness: nimmt die Frage, sucht, baut den Kontext, fragt das Modell. Ohne Oberfläche, damit er sich testen lässt.
import { CONTEXT_SIZE, MAX_ANSWER, MAX_THINKING_ANSWER, SAMPLING, SEARCH_ROUNDS, THINKING_SAMPLING } from '../config.js';
import { buildContext, estimateTokens, fitContext, sourcesOf, toMessages, toPrompt } from '../engine/context.js';
import { DEFAULT_MODEL, isLost, smallerModel } from '../engine/models.js';
import { askForPicks, askForSections, askForTitle, askIfFits } from '../engine/research.js';
import { serverRequest } from '../engine/server.js';
import { splitThinking } from '../engine/thinking.js';
import { bestSections, chosenSections, headingsOf, queryFor, searchFiles } from '../engine/search.js';
import { num, setLang, t } from '../i18n/index.js';
import { prompts } from './prompts.js';

const MAX_WIKIPEDIA_HITS = 5;
// So viele Artikel findet die Suche. Einfach liest die App alle, agentisch wählt das Modell aus.
const FOUND = { simple: 5, agentic: 10 };
const MAX_READ = 3;
// So viele Abschnitte prüft das Modell je Runde höchstens.
const MAX_CHECKS = 5;

const maxAnswer = (thinking) => (thinking ? MAX_THINKING_ANSWER : MAX_ANSWER);

/** Was ein eigener Server genau bekommt. Das Modell im Browser bekommt nur den Text aus den Teilen. */
const requestFor = ({ model, thinking }, parts) => (model.source === 'server' ? serverRequest(model, toMessages(parts), thinking) : null);

export class Session {
  constructor({ model, info = DEFAULT_MODEL, wikipedia, readLinkedFolder }) {
    Object.assign(this, { model, wikipedia, readLinkedFolder });
    this.listeners = new Set();
    const [first] = prompts();
    this.state = {
      info,
      promptId: first.id,
      system: first.text,
      // 'off', 'simple' oder 'agentic'
      wikipedia: 'simple',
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
    return s.wikipedia !== 'off' || (s.searchFolder && !!s.folder);
  }

  /** Zutaten für den Kontext aus den aktuellen Einstellungen. */
  input(question, hits = [], messages = this.state.messages) {
    const s = this.state;
    return {
      question,
      hits,
      system: s.system,
      attachment: s.attachment,
      history: s.history ? messages : [],
      grounding: s.grounding,
      spotlighting: s.spotlighting,
      thinking: s.thinking && s.info.thinks,
      today: s.wikipedia === 'off' ? '' : new Intl.DateTimeFormat(t.locale, { dateStyle: 'long' }).format(new Date()),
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
    this.change({ promptId: id, system: prompts().find((p) => p.id === id).text });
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
    this.stopAsking();
    this.turn = null;
    this.set({ run: null });
    this.change({ messages: [], records: [], draft: '' });
  }

  // Eine Anfrage: erst suchen, dann den Kontext zusammenstellen, dann das Modell fragen.
  // Im Schrittmodus wartet jeder Übergang auf next().

  async send() {
    const { draft, messages, run } = this.state;
    const question = draft.trim();
    if (!question || run) return;
    this.set({ draft: '' });
    await this.start({ question, before: messages, after: [], old: null });
  }

  /** Beantwortet eine Frage neu, mit den Einstellungen von jetzt. Nur ihre Antwort wird ersetzt, was danach kommt, bleibt. */
  async regenerate(index) {
    const { messages, run } = this.state;
    if (run || messages[index]?.role !== 'user') return;
    await this.start({ question: messages[index].text, before: messages.slice(0, index), after: messages.slice(index + 2), old: messages[index + 1] });
  }

  /** Die wievielte Anfrage an das Modell zu einer Nachricht gehört. Antworten des Harness haben keine. */
  recordOf(index) {
    return this.state.messages.slice(0, index).filter((m) => m.role === 'assistant' && !m.fromHarness).length;
  }

  async start({ question, before, after, old }) {
    const s = this.state;
    const turn = (this.turn = {});
    const previous = s.history ? before.findLast((m) => m.role === 'user')?.text : '';
    const query = this.hasSearch ? queryFor(question, previous) : '';
    // Die Zutaten werden vor dem Eintragen der Frage gesammelt, sonst stünde sie auch im Verlauf.
    const base = this.input(question, [], before);
    const slot = this.recordOf(before.length);
    this.set({
      viewing: null,
      tab: this.hasSearch ? 'search' : 'context',
      error: '',
      messages: [...before, { role: 'user', text: question }, ...after],
      run: {
        stage: 'search',
        step: s.step,
        question,
        previous,
        query,
        docsQuery: '',
        rounds: [],
        docs: [],
        hits: [],
        status: '',
        before,
        after,
        old,
        slot,
        base,
        busy: true,
        parts: null,
        answer: '',
        thinking: '',
      },
    });
    if (this.hasSearch) await this.search(turn);
    if (this.turn !== turn) return;
    if (!s.step || !this.hasSearch) await this.toContext(turn);
  }

  patchRun(patch) {
    this.set({ run: { ...this.state.run, ...patch } });
  }

  /** Runs a task with the model. If the graphics chip gets lost, the model restarts and the task runs again, once per question. */
  async withModel(task) {
    const { turn } = this;
    try {
      return await task();
    } catch (e) {
      if (!isLost(e) || !turn || turn.restarted || this.turn !== turn) throw e;
      turn.restarted = true;
      this.patchRun({ restarting: true, answer: '', thinking: '', thinkingNow: false });
      await this.model.restart();
      if (this.turn !== turn) throw e;
      this.patchRun({ restarting: false });
      return task();
    }
  }

  // Die Suche. In Wikipedia läuft sie in Runden: einfach genau eine, agentisch bis zu drei.
  // Der Ordner wird immer einfach durchsucht.

  /** Sucht von vorn. Agentisch formuliert zuerst das Modell die Suchwörter. */
  async search(turn = this.turn) {
    const live = this.newSearch(turn);
    const { query } = this.state.run;
    const docs = this.searchDocs(query, live);
    if (this.state.wikipedia === 'simple') await this.searchRound({ query, by: 'app' }, live);
    if (this.state.wikipedia === 'agentic') {
      const first = await this.chooseWords(live);
      if (live()) await this.searchRound(first, live);
      if (!this.state.run?.step) while (live() && this.nextWords) await this.searchRound(this.nextRound, live);
    }
    await docs;
    if (live()) this.patchRun({ busy: false, status: '' });
  }

  /** Wird die Suche durch eine neue abgelöst oder verworfen, liefert die alte nichts mehr ab. */
  newSearch(turn = this.turn) {
    const id = (this.searchId = {});
    this.stopAsking();
    return () => this.turn === turn && this.searchId === id && this.state.run?.stage === 'search';
  }

  /** Suchwörter für eine weitere Runde, sofern die letzte nichts gebracht hat und noch eine frei ist. */
  get nextWords() {
    const rounds = this.state.run?.rounds ?? [];
    return rounds.length < SEARCH_ROUNDS ? (rounds.at(-1)?.verdict?.next ?? '') : '';
  }

  get nextRound() {
    return { query: this.nextWords, by: this.state.run.rounds.at(-1).verdict.by, asked: this.state.run.rounds.at(-1).verdict.asked };
  }

  /** Ändert die laufende Runde und trägt die Fundstellen aller Runden zusammen, die neuesten zuerst. */
  patchRound(patch) {
    const { run } = this.state;
    const rounds = [...run.rounds.slice(0, -1), { ...run.rounds.at(-1), ...patch }];
    this.patchRun({ rounds, ...this.collect(rounds, run.docs) });
  }

  collect(rounds, docs) {
    const found = rounds.toReversed().flatMap((r) => r.hits);
    const wiki = found.filter((h, i) => found.findIndex((o) => o.text === h.text) === i).slice(0, MAX_WIKIPEDIA_HITS);
    return { docs, hits: [...wiki, ...docs] };
  }

  async searchDocs(query, live) {
    const s = this.state;
    if (!s.folder || !s.searchFolder) return;
    let docs = [];
    try {
      docs = await this.searchFolder(query);
    } catch {
      if (live()) this.addProblem(t.folderDown);
    }
    if (live()) this.patchRun({ docsQuery: query, ...this.collect(this.state.run.rounds, docs) });
  }

  addProblem(text) {
    this.set({ error: [this.state.error, text].filter(Boolean).join(' ') });
  }

  /** Eine Frage an das Modell während der Suche. Es rechnet immer nur an einer. */
  async ask(task, input, live) {
    await this.asking;
    if (!live()) return null;
    const { run, info } = this.state;
    const tried = run.rounds.map((r) => r.query);
    this.patchRun({ modelWorks: true });
    this.asking = this.withModel(() => task(this.model, info, { question: run.question, previous: run.previous, today: run.base.today, tried, ...input })).catch(
      () => null,
    );
    const asked = await this.asking;
    this.asking = null;
    if (!live()) return null;
    this.patchRun({ modelWorks: false });
    return asked;
  }

  stopAsking() {
    if (this.asking) this.model.stop();
  }

  /**
   * Das Modell nennt einen Artikel. Fällt ihm nichts Neues ein, sucht die App mit den Wörtern der Frage.
   * @returns {Promise<{query: string, by: string, asked: object?}>} query ist leer, wenn alles schon versucht ist
   */
  async chooseWords(live) {
    this.patchRun({ status: t.searchStatus.words });
    const { query, rounds } = this.state.run;
    const isNew = (words) => !!words && !rounds.some((r) => r.query.toLowerCase() === words.toLowerCase());
    const asked = await this.ask(askForTitle, {}, live);
    if (isNew(asked?.title)) return { query: asked.title, by: 'model', asked };
    return { query: isNew(query) ? query : '', by: 'app', asked };
  }

  async searchRound({ query, by, asked = null }, live) {
    const { run, wikipedia } = this.state;
    const agentic = wikipedia === 'agentic';
    const status = run.rounds.length ? t.searchStatus.again : t.searchStatus.searching;
    const round = { query, by, asked, found: [], picked: null, articles: [], sections: null, hits: [], rejected: [], checked: null, verdict: null };
    this.patchRun({ status: query && status(query), rounds: [...run.rounds, round] });
    try {
      // Was schon gelesen ist, braucht keine zweite Runde.
      const known = run.rounds.flatMap((r) => r.articles.map((a) => a.href));
      const found = (await this.wikipedia.find(query, FOUND[wikipedia])).filter((a) => !known.includes(a.href));
      if (!live()) return;
      this.patchRound({ found });
      const articles = agentic ? await this.chooseArticles(found, live) : found;
      if (!live()) return;
      this.patchRound({ articles });
      if (articles.length) this.patchRun({ status: t.searchStatus.reading(articles.length) });
      const texts = await this.wikipedia.read(articles);
      if (!live()) return;
      if (agentic) await this.chooseSections(texts, live);
      else this.patchRound({ hits: bestSections(texts, query, MAX_WIKIPEDIA_HITS) });
    } catch {
      if (live()) this.addProblem(t.wikipediaDown);
      return;
    }
    if (agentic && live()) await this.judge(live);
  }

  /** Den Artikel, den das Modell genannt hat, liest die App immer. Dazu wählt es aus den übrigen aus. */
  async chooseArticles(found, live) {
    if (found.length <= 1) return found;
    this.patchRun({ status: t.searchStatus.choosing });
    const picked = await this.ask(askForPicks, { articles: found }, live);
    if (!live()) return [];
    this.patchRound({ picked });
    const picks = (picked?.picks ?? []).map((n) => found[n - 1]);
    const named = found.filter((a) => a.named);
    const chosen = [...named, ...picks.filter((a) => !a.named)];
    return (chosen.length ? chosen : found).slice(0, MAX_READ);
  }

  /**
   * Im genannten Artikel wählt das Modell die Abschnitte nach ihren Überschriften aus.
   * Abschnitte aus den übrigen Artikeln prüft es einzeln, unpassende kommen nicht in den Kontext.
   */
  async chooseSections(texts, live) {
    const { articles, query } = this.state.run.rounds.at(-1);
    const words = `${query} ${this.state.run.query}`;
    const { href } = articles.find((a) => a.named) ?? {};
    const article = texts.find((a) => a.href === href);
    const hits = [];
    if (article) {
      const headings = headingsOf(article.text);
      let sections = null;
      if (headings.length) {
        this.patchRun({ status: t.searchStatus.sections(article.title) });
        sections = await this.ask(askForSections, { article, headings }, live);
        if (!live()) return;
      }
      hits.push(...(sections?.names.length ? chosenSections(article, sections.names, words) : bestSections([article], words, 3)));
      this.patchRound({ sections, hits: [...hits] });
    }
    const others = bestSections(
      texts.filter((a) => a !== article),
      words,
      MAX_CHECKS,
    );
    const rejected = [];
    for (const section of others) {
      if (hits.length >= MAX_WIKIPEDIA_HITS) return;
      this.patchRun({ status: t.searchStatus.checking(section.title) });
      const checked = await this.ask(askIfFits, { section }, live);
      if (!live()) return;
      (checked?.fits ? hits : rejected).push(section);
      this.patchRound({ hits: [...hits], rejected: [...rejected], checked: checked ?? this.state.run.rounds.at(-1).checked });
    }
  }

  /** Ist nichts Passendes dabei, sucht das Modell einen anderen Artikel. */
  async judge(live) {
    const { rounds } = this.state.run;
    if (rounds.at(-1).hits.length) return;
    if (rounds.length === SEARCH_ROUNDS) return this.patchRound({ verdict: { next: '', last: true } });
    const { query, by, asked } = await this.chooseWords(live);
    if (live()) this.patchRound({ verdict: { next: query, by, asked } });
  }

  /** Im Schrittmodus: eine weitere Runde mit den Wörtern des Modells. */
  async searchMore() {
    const live = this.newSearch();
    const round = this.nextRound;
    this.patchRun({ busy: true });
    await this.searchRound(round, live);
    if (live()) this.patchRun({ busy: false, status: '' });
  }

  /** Wiederholt die letzte Runde mit geänderten Suchwörtern. */
  async retry(query) {
    const live = this.newSearch();
    const { run, wikipedia } = this.state;
    this.set({ error: '' });
    this.patchRun({ busy: true, modelWorks: false, rounds: run.rounds.slice(0, -1) });
    await Promise.all([
      wikipedia !== 'off' && this.searchRound({ query, by: 'you' }, live),
      // Agentisch bleiben die Wörter für den Ordner, wie sie waren.
      wikipedia !== 'agentic' && this.searchDocs(query, live),
    ]);
    if (live()) this.patchRun({ busy: false, status: '' });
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
    const { wikipedia } = this.state;
    this.newSearch();
    if (wikipedia === 'off') this.patchRun({ busy: true, docsQuery: query });
    else {
      this.patchRun({ busy: true });
      this.patchRound({ query, by: 'you', asked: null });
    }
    clearTimeout(this.queryTimer);
    this.queryTimer = setTimeout(() => this.state.run?.stage === 'search' && this.retry(query), wikipedia === 'agentic' ? 900 : 350);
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
      const messages = this.withAnswer({ role: 'assistant', fromHarness: true, text: t.noSource, meta: t.fromHarness });
      this.set({ messages, records: this.withRecord(), run: null });
      this.refreshPreview();
      return;
    }
    this.set({ tab: 'context' });
    this.patchRun({ stage: 'context', busy: true });
    let prepared;
    try {
      prepared = await this.withModel(() => this.prepare({ ...run.base, hits: run.hits }));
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
      result = await this.withModel(() =>
        this.model.generate(
          {
            prompt: toPrompt(run.parts),
            params: { ...(thinks ? THINKING_SAMPLING : SAMPLING), max_tokens: maxAnswer(thinks) },
            request: run.request,
            input: run.input,
          },
          show,
        ),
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
      thinkingTokens,
      sources: sourcesOf(run.parts),
      note: this.state.wikipedia !== 'off' && !run.input.hits.length && !run.input.attachment ? t.withoutHits : '',
      meta: t.tokenMeta(num(tokensIn), num(tokensOut)) + cut,
    };
    const { parts, request, dropped, rounds, docs, docsQuery } = run;
    const records = this.withRecord({ parts, request, dropped, rounds, docs, docsQuery, thinking, thinkingTokens });
    if (run.step) {
      this.set({ messages: this.withAnswer(answer), records });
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
      this.set({ messages: this.withAnswer(answer), records, run: null, viewing: run.slot });
      this.refreshPreview();
    }
  }

  next() {
    const { run } = this.state;
    if (!run || run.busy) return;
    if (run.stage === 'search' && this.nextWords) this.searchMore();
    else if (run.stage === 'search') this.toContext();
    else if (run.stage === 'context') this.toAnswer();
    else {
      this.set({ run: null, viewing: run.slot });
      this.refreshPreview();
    }
  }

  /** Während der Suche bricht das die ganze Anfrage ab, die Frage steht dann wieder im Eingabefeld. */
  stop() {
    const { stage, restarting } = this.state.run ?? {};
    if (stage !== 'search' && !restarting) return this.model.stop();
    this.turn = null;
    this.stopAsking();
    this.fail(new Error(''));
  }

  withAnswer(answer) {
    const { before, after, question } = this.state.run;
    return [...before, { role: 'user', text: question }, answer, ...after];
  }

  /** Trägt die Anfrage ein. Beim neu Generieren verschwindet dafür die alte. */
  withRecord(...added) {
    const { slot, old } = this.state.run;
    return this.state.records.toSpliced(slot, old && !old.fromHarness ? 1 : 0, ...added);
  }

  /** Bei einem Fehler steht die Frage wieder im Eingabefeld. Beim neu Generieren bleibt die alte Antwort. */
  fail(error) {
    const { run } = this.state;
    if (run.old) this.set({ messages: this.withAnswer(run.old) });
    else this.set({ messages: run.before, draft: run.question });
    this.set({ run: null, error: isLost(error) ? t.errorLost(smallerModel(this.state.info)?.name) : error.message });
    this.refreshPreview();
  }
}
