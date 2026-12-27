import { Fragment } from 'preact';
import { CONTEXT_SIZE } from '../config.js';
import { num, t } from '../i18n/index.js';
import { SourceLink } from '../ui/SourceLink.jsx';
import { ICONS, Icon, Spinner, Sparks, Switch, Tip } from '../ui/bits.jsx';

const total = (parts) => parts.reduce((n, p) => n + p.tokens, 0);
const byKind = (parts) =>
  Object.keys(t.kinds)
    .map((kind) => ({ kind, tokens: total(parts.filter((p) => p.kind === kind)) }))
    .filter((k) => k.tokens);
const color = (kind) => ({ '--kind': `var(--${kind})` });

export function ContextPane({ session, onExplain }) {
  const s = session.state;
  const { run } = s;
  // Die Suche gehört zum Kontext.
  const active = run && (run.stage !== 'answer' ? (run.modelWorks ? 'model' : 'context') : run.done ? 'answer' : 'model');
  const isPreview = !run && s.viewing === null;
  const current = run?.parts ? run : run ? null : s.viewing !== null ? s.records[s.viewing] : s.preview;
  const parts = current?.parts ?? s.preview.parts;
  const hasSearch = session.hasSearch;
  const willSearch = isPreview && hasSearch;
  const sources = [s.wikipedia !== 'off' && t.sourceNames.wikipedia, s.searchFolder && s.folder && t.sourceNames.folder].filter(Boolean).join(t.sourceNames.and);
  const explain = run?.stage === 'answer' ? t.howAnswer : t.asAnimation;

  return (
    <section class="pane context" aria-label={t.context}>
      <div class="context-head">
        <h2>{t.contextTitle}</h2>
        <div class="line strip-line">
          <ol class="strip" aria-label={t.stripLabel}>
            <li class="strip-input">
              <span>{t.strip.question}</span>
              <span class={active === 'context' ? 'on' : ''}>{t.strip.context}</span>
            </li>
            <li>
              <Icon d={ICONS.next} size={16} box={14} width={1.8} />
              <span class={`strip-model ${active === 'model' ? 'on' : ''}`}>
                <Sparks on={active === 'model'} cols={3} rows={3} size={4} />
                {t.strip.model}
              </span>
            </li>
            <li>
              <Icon d={ICONS.next} size={16} box={14} width={1.8} />
              <span class={active === 'answer' ? 'on' : ''}>{t.strip.answer}</span>
            </li>
          </ol>
          <Tip title={t.stepByStep} text={t.tips.step}>
            <Switch on={s.step} onChange={(step) => session.change({ step })} disabled={!!run}>
              {t.stepByStep}
            </Switch>
          </Tip>
          <button type="button" class="link animation-link" title={explain} aria-label={explain} onClick={() => onExplain(run?.stage === 'answer' ? 'loop' : hasSearch ? 'rag' : 'harness')}>
            <Icon d={ICONS.play} size={16} box={24} width={2} />
            <span class="long">{explain}</span>
            <span class="short">{t.animation}</span>
          </button>
        </div>
        <div>
          <strong class="total">{num(total(parts))}</strong>
          {(s.info.source === 'server' ? t.tokenShareServer : t.tokenShare)(num(CONTEXT_SIZE), Math.max(1, Math.round((total(parts) / CONTEXT_SIZE) * 100)))}
        </div>
        <Growth session={session} parts={parts} />
        <p>{s.history ? t.historyOn : t.historyOff}</p>
        <Dropped dropped={current?.dropped} />
        <div class="legend">
          {byKind(parts).map((k) => (
            <span key={k.kind} style={color(k.kind)}>
              <span aria-hidden="true" class="dot" />
              {t.kinds[k.kind]} {num(k.tokens)}
            </span>
          ))}
        </div>
      </div>
      {run && <StepBar session={session} />}
      <Details session={session} current={current} parts={parts} isPreview={isPreview} />
      {willSearch && <p class="ghost">{t.comingHits(sources)}</p>}
    </section>
  );
}

/** Ein Balken je Anfrage: Länge = Größe des Kontexts, Farben = Anteile. */
function Growth({ session, parts }) {
  const { records, run, viewing, preview } = session.state;
  const willSearch = !run && session.hasSearch;
  const rows = (run && !run.done ? session.withRecord({ parts }) : records).map((r) => r.parts);
  // Die nächste Anfrage steht immer dabei, sonst ändern die Balken beim Auswählen ihre Größe.
  if (!run) rows.push(preview.parts);
  const max = Math.max(...rows.map(total));
  const selected = run ? run.slot : (viewing ?? rows.length - 1);
  // Vier passen hin: die neuesten, oder ältere, wenn eine davon gewählt ist.
  const offset = Math.max(0, Math.min(rows.length - 4, selected));
  const shown = rows.slice(offset, offset + 4);
  return (
    <div role="group" aria-label={t.growthLabel} class="growth">
      {shown.map((row, i) => {
        const n = i + offset;
        const next = !run && n >= records.length;
        const name = next ? t.nextRequest : t.request(n + 1);
        return (
          <button type="button" key={n} aria-pressed={n === selected} disabled={!!run} aria-label={t.growthButton(name, num(total(row)))} onClick={() => session.set({ viewing: n < records.length ? n : null })}>
            <span class="name">{name}</span>
            <span class="space">
              <span class="stack" style={{ width: Math.max(4, ((willSearch ? 68 : 100) * total(row)) / max) + '%' }}>
                {byKind(row).map((k) => (
                  <span key={k.kind} style={{ flex: `${k.tokens} 1 0`, background: `var(--${k.kind})` }} />
                ))}
              </span>
              {next && willSearch && <span class="coming">{t.plusHits}</span>}
            </span>
            <span class="tokens">{num(total(row))}</span>
          </button>
        );
      })}
    </div>
  );
}

function Dropped({ dropped }) {
  if (!dropped) return null;
  const what = [
    dropped.history && t.droppedHistory(dropped.history),
    dropped.hits && t.droppedHits(dropped.hits),
    dropped.file && t.droppedFile,
  ].filter(Boolean);
  return what.length ? <p class="warning">{t.dropped(what.join(', '))}</p> : null;
}

function StepBar({ session }) {
  const { run, history } = session.state;
  if (!run.step) return null;
  const text = {
    search: run.busy ? t.stepSearching : t.stepSearch,
    context: t.stepContext,
    answer: run.done ? (history ? t.stepDoneHistory : t.stepDoneForgets) : run.thinkingNow ? t.stepThinking : t.stepWriting,
  }[run.stage];
  const label = { search: session.nextWords ? t.searchAgain : session.withoutSource && !run.busy ? t.abortHere : t.toContext, context: t.toModel, answer: t.done }[run.stage];
  return (
    <div class="step-bar">
      <p>{text}</p>
      <button type="button" class="button primary" disabled={run.busy} onClick={() => session.next()}>
        {run.busy && <Spinner />}
        {label}
      </button>
    </div>
  );
}

const Block = ({ kind, title, text, tokens, href, document, isNew }) => (
  <div class="block" style={color(kind)}>
    <div class="block-head">
      <span aria-hidden="true" class="dot" />
      <strong>
        {href || document ? <SourceLink source={{ href, document }}>{title}</SourceLink> : title}
      </strong>
      {isNew && <span class="new">{t.isNew}</span>}
      {tokens !== undefined && <span class="muted push">{t.tokens(num(tokens))}</span>}
    </div>
    <div class="block-text">{text}</div>
  </div>
);

function Tabs({ session, first }) {
  const { tab } = session.state;
  return (
    <div role="group" aria-label={t.display} class="segments">
      {[
        ['context', first],
        ['search', t.search],
        ['thinking', t.thinking],
      ].map(([id, name]) => (
        <button type="button" key={id} aria-pressed={tab === id} onClick={() => session.set({ tab: id })}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** Jede Runde der Suche: Suchwörter, gelesene Artikel, Abschnitte und die Entscheidung des Modells. */
function Search({ session, isPreview }) {
  const { run, records, viewing, wikipedia } = session.state;
  const shown = run ?? (isPreview ? null : records[viewing]);
  const { rounds = [], docs = [], docsQuery = '' } = shown ?? {};
  const editing = !!run?.step && run.stage === 'search';
  if (!rounds.length && !docsQuery && !run?.status) {
    const searched = isPreview || (run && run.stage === 'search');
    return (
      <div class="details">
        <p class="muted">{searched ? (session.hasSearch ? t.searchSoon : t.searchOff) : t.searchWasOff}</p>
      </div>
    );
  }
  const numbered = rounds.length > 1 || rounds.some((r) => r.asked || r.verdict || r.rejected.length);
  return (
    <div class="details" tabIndex={0} role="region" aria-label={t.search}>
      {!!run?.status && <p class="muted">{run.status}</p>}
      {rounds.map((r, i) => (
        <section class="round" key={i}>
          {numbered && <h3>{t.round(i + 1)}</h3>}
          <Words id="query" query={r.query} by={t.wordsBy[r.by]} session={editing && i === rounds.length - 1 ? session : null} />
          <Asked asked={r.asked} />
          {r.found.length > r.articles.length && <Articles label={t.articlesFound(r.found.length)} articles={r.found} />}
          <Asked asked={r.picked} />
          {r.articles.some((a) => a.named) && r.found.length > 1 && <p>{t.namedArticle(r.articles.find((a) => a.named).title)}</p>}
          {r.articles.length > 0 && <Articles label={t.articlesRead(r.articles.length)} articles={r.articles} />}
          {r.sections && <p>{t.sectionsChosen(r.articles.find((a) => a.named).title)}</p>}
          <Asked asked={r.sections} />
          {r.hits.length > 0 && <p>{t.sectionsTaken}</p>}
          <Hits hits={r.hits} />
          {!r.hits.length && !r.rejected.length && (!run?.busy || i < rounds.length - 1) && <p class="muted">{t.nothingFound}</p>}
          {r.rejected.length > 0 && (
            <div class="verdict">
              <Articles label={t.rejected} articles={r.rejected.filter((h, n) => r.rejected.findIndex((o) => o.href === h.href) === n)} />
              <Asked asked={r.checked} />
            </div>
          )}
          {r.verdict && <p>{r.verdict.last ? t.verdict.last : r.verdict.next ? t.verdict.again(r.verdict.next) : t.verdict.stuck}</p>}
        </section>
      ))}
      {docsQuery && (
        <section class="round">
          <h3>{t.kinds.docs}</h3>
          <Words id="docs-query" query={docsQuery} by={t.wordsBy.app} session={editing && wikipedia === 'off' ? session : null} />
          <Hits hits={docs} />
          {!docs.length && !run?.busy && <p class="muted">{t.nothingFound}</p>}
        </section>
      )}
      {editing && !run.busy && <p class="muted">{hitInfo(session)}</p>}
    </div>
  );
}

const Articles = ({ label, articles }) => (
  <p>
    {label}{' '}
    {articles.map((a, i) => (
      <Fragment key={a.href}>
        {i > 0 && ', '}
        <SourceLink source={a}>{a.title}</SourceLink>
      </Fragment>
    ))}
  </p>
);

/** Suchwörter, mit session änderbar. */
const Words = ({ id, query, by, session }) =>
  session ? (
    <>
      <label for={id}>{t.searchWords}</label>
      <input id={id} value={query} onInput={(e) => session.typeQuery(e.currentTarget.value)} />
    </>
  ) : (
    <p>
      {t.searchWords}: <strong>{query || '–'}</strong> <span class="muted">({by})</span>
    </p>
  );

const Hits = ({ hits }) => hits.map((h) => <Block key={h.title + h.text} {...h} title={h.title} />);

/** Was das Modell während der Suche bekam und schrieb, Zeichen für Zeichen. */
const Asked = ({ asked }) =>
  asked?.prompt ? (
    <div class="asked">
      <p class="muted">
        {t.modelWrote} {asked.text || t.emptyAnswer}
      </p>
      <details>
        <summary>{t.modelGot}</summary>
        <pre>{asked.prompt}</pre>
      </details>
    </div>
  ) : null;

/** Das ganze Nachdenken der gezeigten Anfrage. */
function Thinking({ session, isPreview }) {
  const { run, records, viewing, info, thinking } = session.state;
  const shown = run ?? (isPreview ? null : records[viewing]);
  if (shown?.thinking)
    // column-reverse in .thinking hält die Ansicht beim neuesten Satz.
    return (
      <div class="details thinking" tabIndex={0} role="region" aria-label={t.thinking}>
        <div>
          <p class="muted small">
            {shown.thinkingTokens !== undefined && `${t.tokens(num(shown.thinkingTokens))}. `}
            {t.thinkingInfo}
          </p>
          <div class="block-text">{shown.thinking}</div>
        </div>
      </div>
    );
  const empty = !info.thinks ? t.thinkingImpossible : !isPreview && !run ? t.thinkingWasOff : thinking ? t.thinkingSoon : t.thinkingOff;
  return (
    <div class="details">
      <p class="muted">{empty}</p>
    </div>
  );
}

function Details({ session, current, parts, isPreview }) {
  const s = session.state;
  const { run } = s;

  if (s.tab === 'search') {
    return (
      <>
        <div class="line between details-head">
          <Tabs session={session} first={run?.step && run.stage === 'answer' ? t.strip.answer : t.context} />
        </div>
        <Search session={session} isPreview={isPreview} />
      </>
    );
  }
  if (s.tab === 'thinking') {
    return (
      <>
        <div class="line between details-head">
          <Tabs session={session} first={run?.step && run.stage === 'answer' ? t.strip.answer : t.context} />
        </div>
        <Thinking session={session} isPreview={isPreview} />
      </>
    );
  }
  if (run?.step && run.stage === 'answer') {
    return (
      <>
      <div class="line between details-head">
        <Tabs session={session} first={t.strip.answer} />
      </div>
      <div class="details">
        <Block kind="ink" title={t.answer} text={run.answer || '…'} tokens={run.answerTokens} />
      </div>
      </>
    );
  }
  const showNew = isPreview || !!run;
  return (
    <>
      <div class="line between details-head">
        <Tabs session={session} first={t.context} />
        <div role="group" aria-label={t.display} class="segments">
          {[
            ['read', t.readable],
            ['source', t.raw],
          ].map(([id, name]) => (
            <button type="button" key={id} aria-pressed={s.view === id} onClick={() => session.set({ view: id })}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <div class="details" tabIndex={0} role="region" aria-label={t.wholeContext}>
        {s.view === 'read' ? (
          parts
            .filter((p) => p.kind !== 'tmpl')
            .map((p, i, shown) =>
              p.kind !== 'guard' ? (
                <Block key={i} {...p} isNew={p.isNew && showNew} />
              ) : (
                shown[i - 1]?.kind !== 'guard' && <Rules key={i} rules={shown.filter((r) => r.kind === 'guard')} />
              ),
            )
        ) : (
          current?.request ? (
            <pre>{JSON.stringify(current.request, null, 2)}</pre>
          ) : (
          <pre>
            {parts.map((p, i) => (
              <span key={i} class={p.kind === 'tmpl' ? 'muted' : 'colored'} style={color(p.kind)}>
                {p.text}
              </span>
            ))}
          </pre>
          )
        )}
      </div>
    </>
  );
}

/** Alle Regeln in einem Block. Der Tooltip sagt, woher eine Regel kommt. */
const Rules = ({ rules }) => (
  <div class="block" style={color('guard')}>
    <div class="block-head">
      <span aria-hidden="true" class="dot" />
      <strong class="grow">{t.kinds.guard}</strong>
      <span class="muted">{t.tokens(num(total(rules)))}</span>
    </div>
    <ul class="rules">
      {rules.map((r) => (
        <li key={r.title}>
          <Tip title={r.title} text={r.origin}>
            <strong class="rule-name" tabIndex={0}>
              {r.title}
            </strong>
          </Tip>
          <span>{r.text}</span>
        </li>
      ))}
    </ul>
  </div>
);

function hitInfo(session) {
  const { run } = session.state;
  if (run.hits.length) return t.hits(run.hits.length);
  return session.withoutSource ? t.noHitsStop : t.noHits;
}
