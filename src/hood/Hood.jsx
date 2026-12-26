import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n/index.js';
import { Sparks } from '../ui/bits.jsx';
import badge from './cc-by-sa.svg';
import { FLOWS } from './flows.js';

const STAGE_WIDTH = 1096;
const LOOP_PHASES = 5;
const WORD_MS = 420;
const FIRST_WORD_MS = 1000;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const stepCount = (tab) => (tab === 'loop' ? t.animations.loop.rounds.length * LOOP_PHASES - 1 : FLOWS[tab].steps.length);

function caption(tab, at) {
  if (tab !== 'loop') return t.animations[tab].steps[at];
  const { steps, rounds, picks, pickOther, pickStop } = t.animations.loop;
  const phase = at % LOOP_PHASES;
  const round = Math.floor(at / LOOP_PHASES);
  const [head, text] = steps[phase];
  if (phase !== 3) return [head, text];
  return [head, round === rounds.length - 1 ? pickStop : picks[round] ? pickOther : text];
}

/** So lange bleibt ein Schritt stehen, in Millisekunden: Zeit zum Lesen und für die Antwort Wort für Wort. */
function duration(tab, at) {
  const last = at === stepCount(tab) - 1;
  if (tab === 'loop') return (at >= 2 * LOOP_PHASES ? 1500 : 2300) + (last ? 2500 : 0);
  const [head, text = '', says = ''] = caption(tab, at);
  const reading = 1600 + (head.length + text.length) * 32;
  const writing = says ? FIRST_WORD_MS + says.split(' ').length * WORD_MS + 1500 : 0;
  return Math.max(reading, writing) + (last ? 2000 : 0);
}

export function Hood({ tab, onTab, paused }) {
  const [at, setAt] = useState(0);
  // Wechselt bei jedem Schritt zwischen a und b, damit CSS-Animationen neu starten.
  const [turn, setTurn] = useState(0);
  const [playing, setPlaying] = useState(!calm());
  const go = (next) => {
    setAt(next);
    setTurn((n) => n + 1);
  };
  const safeAt = Math.min(at, stepCount(tab) - 1);

  useEffect(() => {
    go(0);
    setPlaying(!calm());
  }, [tab]);
  useEffect(() => {
    if (!playing || paused) return;
    const timer = setTimeout(() => go((safeAt + 1) % stepCount(tab)), duration(tab, safeAt));
    return () => clearTimeout(timer);
  }, [playing, paused, tab, safeAt, turn]);

  const { title, intro } = t.animations[tab];
  const [head, text] = caption(tab, safeAt);
  const suffix = turn % 2 ? 'a' : 'b';
  return (
    <main class="hood">
      <div class="hood-inner">
        <div class="hood-bar">
          <div role="group" aria-label={t.pickAnimation} class="hood-tabs">
            {Object.entries(t.tabs).map(([id, name]) => (
              <button type="button" key={id} aria-pressed={id === tab} onClick={() => (id === tab ? go(0) : onTab(id))} class="tab">
                {name}
              </button>
            ))}
          </div>
          <div class="hood-controls">
            <button type="button" class="button primary play" onClick={() => setPlaying(!playing)}>
              {playing ? t.pause : t.play}
            </button>
            <button
              type="button"
              class="button"
              onClick={() => {
                setPlaying(false);
                go((safeAt + 1) % stepCount(tab));
              }}
            >
              {t.oneStep}
            </button>
            <button type="button" class="button" onClick={() => go(0)}>
              {t.restart}
            </button>
          </div>
        </div>
        <div class="hood-title">
          <h2>{title}</h2>
          <span class="muted">{intro}</span>
        </div>
        <p class="caption" aria-live={playing ? 'off' : 'polite'}>
          <strong>{head}</strong> {text}
        </p>
        <Stage height={tab === 'loop' ? 424 : 486}>{tab === 'loop' ? <Loop at={safeAt} suffix={suffix} /> : <Flow tab={tab} at={safeAt} suffix={suffix} />}</Stage>
        <p class="copyright">
          Copyright 2026 Raphael Kirchner
          <a href={t.licenseUrl} target="_blank" rel="noopener license" title={t.licenseTitle}>
            <img src={badge} alt="CC BY-SA 4.0" width="88" height="31" />
          </a>
        </p>
      </div>
    </main>
  );
}

/** Die Bühne hat feste Maße und wird auf schmalen Fenstern verkleinert. */
function Stage({ height, children }) {
  const ref = useRef();
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) => setZoom(Math.min(1, e.contentRect.width / STAGE_WIDTH)));
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ height: height * zoom + 'px' }}>
      <div class="stage" style={{ width: STAGE_WIDTH + 'px', height: height + 'px', transform: `scale(${zoom})` }}>
        {children}
      </div>
    </div>
  );
}

// Bausteine der Bühne

const Box = ({ on, x, y, w, h, class: cls = '', children }) => (
  <div class={`node ${cls} ${on ? 'on' : ''}`} style={{ left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }}>
    {children}
  </div>
);

const Arrow = ({ x, y, turn = 0, on }) => (
  <svg aria-hidden="true" width="94" height="40" viewBox="0 0 94 40" fill="none" stroke-linejoin="round" class={`arrow ${on ? 'on' : ''}`} style={{ left: x - 47 + 'px', top: y - 20 + 'px', transform: `rotate(${turn}deg)` }}>
    <path d="M8 20H62" stroke="currentColor" stroke-width="16" stroke-linecap="round" />
    <path d="M60 5L86 20L60 35Z" fill="currentColor" stroke="currentColor" stroke-width="8" />
    <path d="M6 20H82" stroke="#fff" stroke-width="6" stroke-dasharray="12 14" stroke-linecap="round" class="march" />
  </svg>
);

const appear = (suffix, ms) => ({ animation: `show-${suffix} .25s ${ms}ms both` });

/** Text, der Wort für Wort erscheint. */
const Words = ({ text, suffix, writing }) =>
  text.split(' ').map((word, i) => (
    <span key={i} style={writing ? appear(suffix, FIRST_WORD_MS + i * WORD_MS) : {}}>
      {word}{' '}
    </span>
  ));

// Token für Token

const Chip = ({ text, fresh, style }) => (
  <span class={`chip ${fresh ? 'new' : ''}`} style={{ width: Math.round(text.length * 13.3 + 32) + 'px', ...style }}>
    {text}
  </span>
);

function Loop({ at, suffix }) {
  const texts = t.animations.loop;
  const round = Math.floor(at / LOOP_PHASES);
  const phase = at % LOOP_PHASES;
  const options = texts.rounds.map(Object.entries);
  const pick = texts.picks[round];
  const chosen = options[round][pick][0];
  const tokens = [...texts.start, ...options.slice(0, round).map((o, i) => o[texts.picks[i]][0])];
  return (
    <>
      <Box on={phase === 0 || phase === 4} x={0} y={0} w={1096} h={112} class="tape-box">
        <div class="tape-head">
          <span>{texts.soFar}</span>
          <span>{texts.round(round + 1, options.length)}</span>
        </div>
        <div class="tape">
          {tokens.map((token, i) => (
            <Chip key={i} text={token} style={phase === 0 ? { animation: `scan 1.4s ${i * 0.12}s infinite` } : {}} />
          ))}
          {phase === 4 && <Chip key="new" fresh text={chosen} style={appear(suffix, 700)} />}
        </div>
      </Box>
      <span class="stage-label" style={{ left: '144px' }}>
        {texts.goesIn}
      </span>
      <span class="stage-label" style={{ right: '172px' }}>
        {texts.append}
      </span>
      <Box on={phase === 1} x={0} y={226} w={220} h={198} class="centered">
        <strong class="node-name">{t.model}</strong>
        <Sparks on={phase === 1} cols={10} rows={5} size={13} />
        <span>{phase === 0 ? texts.reads : phase === 1 ? texts.computes : t.modelWaits}</span>
      </Box>
      <Box on={phase === 2} x={334} y={226} w={410} h={198} class="probs">
        <span class="muted">{texts.next}</span>
        {options[round].map(([token, percent], i) => {
          const winner = phase > 2 && i === pick;
          return (
            <div key={i} class={`prob ${winner ? 'winner' : ''}`} style={{ opacity: phase < 2 ? 0 : phase > 2 && !winner ? 0.5 : 1 }}>
              <span class="mono token">{token}</span>
              <span class="bar">
                <span style={{ width: phase > 1 ? percent + '%' : 0, transition: phase === 2 ? 'width .8s .3s' : 'none' }} />
              </span>
              <span class="value">{phase > 1 ? percent + ' %' : ''}</span>
            </div>
          );
        })}
      </Box>
      <Box on={phase === 3} x={858} y={226} w={200} h={198} class="centered">
        <span class="muted">{texts.chosen}</span>
        <span class="chosen">{phase >= 3 && <Chip key={round} fresh text={chosen} style={phase === 3 ? appear(suffix, 700) : {}} />}</span>
      </Box>
      <Arrow x={110} y={169} turn={90} on={phase === 0} />
      <Arrow x={277} y={325} on={phase === 2} />
      <Arrow x={801} y={325} on={phase === 3} />
      <Arrow x={958} y={169} turn={-90} on={phase === 4} />
    </>
  );
}

// Abläufe mit Harness, Modell, Ergebnis und Kasten: [x, y, Drehung]
const ARROWS = {
  uh: [245, 190],
  hm: [835, 160],
  mh: [835, 220, 180],
  mr: [993, 336, 90],
  rh: [835, 438, 180],
  hr: [735, 341, 90],
  hd: [410, 341, 90],
  dh: [530, 341, -90],
  su: [490, 276, -90],
  vu: [655, 276, -90],
};
// Diese Pfeile erscheinen nur, solange sie laufen.
const PASSING = ['su', 'vu', 'rh', 'hr'];

function Flow({ tab, at, suffix }) {
  const flow = FLOWS[tab];
  const texts = t.animations[tab];
  const step = flow.steps[at];
  const says = texts.steps[at][2];
  const before = at > 0 ? flow.steps[at - 1].rows : '';
  const { active } = step;
  const isTool = tab === 'tools';
  const used = new Set(flow.steps.map((s) => s.arrow));
  const written = flow.steps.findLastIndex((s, i) => i <= at && s.writes === 'result');
  const showResult = step.writes === 'result' || step.done;
  const thinking = !!step.writes && active === 'm';

  return (
    <>
      <Box x={0} y={100} w={190} h={180} on={active === 'u'}>
        <strong class="node-name">{t.you}</strong>
        <span class="bubble">{texts.user}</span>
      </Box>

      <Box on={active === 'h'} x={300} y={0} w={480} h={texts.box ? 290 : 486} class="harness-box">
        <strong class="node-name">{t.harness}</strong>
        {step.badge ? <span class={`badge ${step.badge === 'without' ? 'bad' : 'good'}`}>{step.stop ? t.noSourceBadge : texts[step.badge]}</span> : <span class="muted small">{t.contextNow}</span>}
      </Box>
      {!texts.box && (
        <>
          <span class="muted small shelves">{t.shelves}</span>
          <div class={`shelf ${step.shelf === 'sys' ? 'on' : ''}`} style={{ left: '320px', '--kind': 'var(--sys)' }}>
            <strong>{t.systemPrompt}</strong>
            <span class="small">{t.shelfSystem}</span>
          </div>
          <div class={`shelf ${step.shelf === 'hist' ? 'on' : ''}`} style={{ left: '550px', '--kind': 'var(--hist)' }}>
            <strong>{t.history}</strong>
            <span class="small">{step.saved ? t.shelfHistoryNew : t.shelfHistory}</span>
          </div>
        </>
      )}
      {texts.box && (
        <Box on={active === 'd'} x={300} y={392} w={350} h={94} class="source-box">
          <strong>{texts.box}</strong>
          <div class="box-items">
            {texts.items.map((name, i) => (
              <span
                key={name}
                class={`mono item ${step.hit && i === flow.hitItem ? 'hit' : ''}`}
                style={{ opacity: !isTool || (step.items ?? 0) > i ? 1 : 0, animation: step.search ? `scan 1.2s ${i * 0.35}s infinite` : 'none' }}
              >
                {name}
              </span>
            ))}
          </div>
        </Box>
      )}

      <Box on={active === 'm'} x={890} y={40} w={206} h={240} class="centered">
        <strong class="node-name">{t.model}</strong>
        <Sparks on={thinking} cols={10} rows={6} size={13} />
        <span key={at} class={`says ${step.writes === 'model' ? 'speaking' : 'muted'}`}>
          {step.writes === 'model' ? <Words text={says} suffix={suffix} writing /> : thinking ? t.modelWorks : step.arrow === 'hm' ? t.modelGets : t.modelWaits}
        </span>
      </Box>

      <Box on={active === 'r' || step.writes === 'result'} x={texts.box ? 690 : 890} y={392} w={texts.box ? 406 : 206} h={94} class="result-box">
        <strong>{t.result}</strong>
        {showResult && (
          <span key={written} class={`says speaking ${step.bad ? 'bad' : ''}`}>
            <Words text={texts.steps[written][2]} suffix={suffix} writing={step.writes === 'result'} />
          </span>
        )}
      </Box>

      {Object.entries(flow.rows).map(([key, kind]) => {
        const i = step.rows.indexOf(key);
        const fresh = i >= 0 && !before.includes(key);
        const [name, text] = texts.rows[key];
        return (
          <div
            key={key}
            class={`row ${fresh ? 'fresh' : ''}`}
            style={{ top: 52 + Math.max(0, i) * 56 + 'px', opacity: i >= 0 ? 1 : 0, '--kind': `var(--${kind})`, ...(fresh ? { animation: `show-${suffix} .5s .4s both` } : {}) }}
          >
            <strong>{name}</strong>
            <span>{text}</span>
          </div>
        );
      })}

      {[...used]
        .filter((name) => name && (!PASSING.includes(name) || step.arrow === name))
        .map((name) => {
          const [x, y, turn] = ARROWS[name];
          return <Arrow key={name} x={x} y={y} turn={turn} on={step.arrow === name} />;
        })}
    </>
  );
}
