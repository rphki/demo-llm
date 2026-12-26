import { CONTEXT_SIZE } from '../config.js';
import { KINDS } from '../engine/context.js';
import { ICONS, Icon, Spinner } from '../ui/bits.jsx';

const num = (n) => n.toLocaleString('de-DE');
const total = (parts) => parts.reduce((n, p) => n + p.tokens, 0);
const byKind = (parts) =>
  Object.keys(KINDS)
    .map((kind) => ({ kind, tokens: total(parts.filter((p) => p.kind === kind)) }))
    .filter((k) => k.tokens);
const color = (kind) => ({ '--kind': `var(--${kind})` });
const STEPS = ['Frage', 'Suche', 'Kontext', 'Modell', 'Antwort'];
const ACTIVE = { search: [1], context: [2], answer: [3, 4] };

export function ContextPane({ session, onExplain }) {
  const s = session.state;
  const { run } = s;
  const isPreview = !run && s.viewing === null;
  const current = run?.parts ? run : run ? null : s.viewing !== null ? s.records[s.viewing] : s.preview;
  const parts = current?.parts ?? s.preview.parts;
  const number = run ? s.records.length + (run.done ? 0 : 1) : s.viewing + 1;
  const hasSearch = session.hasSearch;
  const willSearch = isPreview && hasSearch;
  const sources = [s.wikipedia && 'Wikipedia', s.searchFolder && s.folder && 'deinem Ordner'].filter(Boolean).join(' und ');

  return (
    <section class="pane context" aria-label="Kontext">
      <div class="context-head">
        <div class="line between">
          <h2>Was das Modell bekommt</h2>
          <span class="muted">{isPreview ? 'Nächste Anfrage, noch nicht abgeschickt' : `Anfrage ${number}${run ? '' : ', abgeschickt'}`}</span>
        </div>
        <div class="line">
          <ol class="strip" aria-label="Ablauf einer Anfrage">
            {STEPS.map((name, i) => (
              <li key={name}>
                <span class={`${run && ACTIVE[run.stage].includes(i) ? 'on' : ''} ${i === 1 && !hasSearch ? 'off' : ''}`}>{name}</span>
                {i < STEPS.length - 1 && <Icon d={ICONS.next} size={14} box={14} width={1.8} />}
              </li>
            ))}
          </ol>
          <button type="button" class="link" onClick={() => onExplain(run?.stage === 'answer' ? 'loop' : hasSearch ? 'rag' : 'harness')}>
            {run?.stage === 'answer' ? 'So entsteht die Antwort' : 'Ablauf als Animation'}
          </button>
        </div>
        <div>
          <strong class="total">{num(total(parts))}</strong> von {num(CONTEXT_SIZE)} Tokens, das sind {Math.max(1, Math.round((total(parts) / CONTEXT_SIZE) * 100))} % des Kontextfensters
        </div>
        <Growth session={session} parts={parts} isPreview={isPreview} willSearch={willSearch} />
        <p>{s.history ? 'Der Verlauf geht jedes Mal komplett mit und wird immer länger.' : 'Der Verlauf ist aus. Das Modell sieht nur die neue Frage.'}</p>
        <Dropped dropped={current?.dropped} />
        <div class="legend">
          {byKind(parts).map((k) => (
            <span key={k.kind} style={color(k.kind)}>
              <span aria-hidden="true" class="dot" />
              {KINDS[k.kind]} {num(k.tokens)}
            </span>
          ))}
        </div>
      </div>
      {run && <StepBar session={session} />}
      <Details session={session} parts={parts} isPreview={isPreview} />
      {willSearch && <p class="ghost">Nach dem Senden sucht die App in {sources}. Die Fundstellen kommen dann hier dazu.</p>}
    </section>
  );
}

/** Ein Balken je Anfrage: Länge = Größe des Kontexts, Farben = Anteile. */
function Growth({ session, parts, isPreview, willSearch }) {
  const { records, run, viewing } = session.state;
  const rows = records.map((r) => r.parts);
  if (isPreview || (run && !run.done)) rows.push(parts);
  const shown = rows.slice(-4);
  const offset = rows.length - shown.length;
  const max = Math.max(...rows.map(total));
  const selected = viewing ?? rows.length - 1;
  return (
    <div role="group" aria-label="Größe des Kontexts je Anfrage" class="growth">
      {shown.map((row, i) => {
        const n = i + offset;
        const next = isPreview && n >= records.length;
        const name = next ? 'Nächste Anfrage' : `Anfrage ${n + 1}`;
        return (
          <button type="button" key={n} aria-pressed={n === selected} disabled={!!run} aria-label={`${name}: ${num(total(row))} Tokens, Kontext anzeigen`} onClick={() => session.set({ viewing: n < records.length ? n : null })}>
            <span class="name">{name}</span>
            <span class="space">
              <span class="stack" style={{ width: Math.max(4, ((willSearch ? 68 : 100) * total(row)) / max) + '%' }}>
                {byKind(row).map((k) => (
                  <span key={k.kind} style={{ flex: `${k.tokens} 1 0`, background: `var(--${k.kind})` }} />
                ))}
              </span>
              {next && willSearch && <span class="coming">+ Fundstellen</span>}
            </span>
            <span class="tokens">{num(total(row))}</span>
          </button>
        );
      })}
      {!isPreview && !run && (
        <button type="button" class="link" onClick={() => session.set({ viewing: null })}>
          Nächste Anfrage ansehen
        </button>
      )}
    </div>
  );
}

function Dropped({ dropped }) {
  if (!dropped) return null;
  const what = [
    dropped.history && (dropped.history === 1 ? 'die älteste Runde im Verlauf' : `die ältesten ${dropped.history} Runden im Verlauf`),
    dropped.hits && (dropped.hits === 1 ? 'eine Fundstelle' : `${dropped.hits} Fundstellen`),
    dropped.file && 'das Ende des Dokuments',
  ].filter(Boolean);
  return what.length ? <p class="warning">Das Kontextfenster ist voll. Weggelassen: {what.join(', ')}.</p> : null;
}

function StepBar({ session }) {
  const { run, history } = session.state;
  if (!run.step) return null;
  const text = {
    search: 'Die App sucht mit diesen Wörtern. Du kannst sie ändern.',
    context: 'Genau das geht jetzt an das Modell. Mehr weiß es nicht über das Gespräch.',
    answer: run.done ? `Das Modell hat geantwortet.${history ? ' Beim nächsten Mal steht die Antwort im Verlauf.' : ' Der Verlauf ist aus, also vergisst es sie sofort.'}` : 'Das Modell schreibt Token für Token.',
  }[run.stage];
  const label = { search: session.withoutSource && !run.busy ? 'Hier abbrechen' : 'Weiter zum Kontext', context: 'An das Modell schicken', answer: 'Fertig' }[run.stage];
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

const Block = ({ kind, title, text, tokens, href, isNew }) => (
  <div class="block" style={color(kind)}>
    <div class="block-head">
      <span aria-hidden="true" class="dot" />
      <strong>
        {href ? (
          <a href={href} target="_blank" rel="noopener">
            {title}
          </a>
        ) : (
          title
        )}
      </strong>
      {isNew && <span class="new">neu</span>}
      {tokens !== undefined && <span class="muted push">{num(tokens)} Tokens</span>}
    </div>
    <div class="block-text">{text}</div>
  </div>
);

function Details({ session, parts, isPreview }) {
  const s = session.state;
  const { run } = s;

  if (run?.step && run.stage === 'search') {
    return (
      <div class="details">
        <label for="query">Suchwörter</label>
        <input id="query" value={run.query} onInput={(e) => session.typeQuery(e.currentTarget.value)} />
        <p class="muted">{hitInfo(session)}</p>
        {run.hits.map((h) => (
          <Block key={h.title + h.text} {...h} title={`${KINDS[h.kind]}: ${h.title}`} />
        ))}
      </div>
    );
  }
  if (run?.step && run.stage === 'answer') {
    return (
      <div class="details">
        <Block kind="ink" title="Antwort des Modells" text={run.answer || '…'} tokens={run.answerTokens} />
      </div>
    );
  }
  const showNew = isPreview || !!run;
  return (
    <>
      <div class="line between details-head">
        <h3>Der ganze Kontext</h3>
        <div role="group" aria-label="Darstellung" class="segments">
          {[
            ['read', 'Lesbar'],
            ['source', 'Quelltext'],
          ].map(([id, name]) => (
            <button type="button" key={id} aria-pressed={s.view === id} onClick={() => session.set({ view: id })}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <div class="details" tabIndex={0} role="region" aria-label="Der ganze Kontext">
        {s.view === 'read' ? (
          parts.filter((p) => p.kind !== 'tmpl').map((p, i) => <Block key={i} {...p} isNew={p.isNew && showNew} />)
        ) : (
          <pre>
            {parts.map((p, i) => (
              <span key={i} class={p.kind === 'tmpl' ? 'muted' : 'colored'} style={color(p.kind)}>
                {p.text}
              </span>
            ))}
          </pre>
        )}
      </div>
    </>
  );
}

function hitInfo(session) {
  const { run } = session.state;
  if (run.busy) return 'Die App sucht …';
  if (run.hits.length) return `${run.hits.length} ${run.hits.length === 1 ? 'Fundstelle kommt' : 'Fundstellen kommen'} in den Kontext:`;
  return session.withoutSource ? 'Kein Treffer. „Nur mit Quelle“ ist an, darum fragt der Harness das Modell gar nicht erst.' : 'Kein Treffer. Der Kontext bleibt ohne Suchergebnis.';
}
