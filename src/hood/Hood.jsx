import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { FLOWS, LOOP_CAPTIONS, PICKS, ROUNDS, START_TOKENS } from './flows.js';

export const TABS = [
  ['loop', 'Token für Token'],
  ['harness', 'Der Harness'],
  ['rag', 'RAG'],
  ['tools', 'Werkzeuge'],
  ['grounding', 'Grounding'],
  ['spotlighting', 'Spotlighting'],
];
const STAGE_WIDTH = 1096;
const LOOP_PHASES = 5;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const stepCount = (tab) => (tab === 'loop' ? ROUNDS.length * LOOP_PHASES - 1 : FLOWS[tab].steps.length);

/** So lange bleibt ein Schritt stehen, in Millisekunden. */
function duration(tab, at) {
  const last = at === stepCount(tab) - 1;
  if (tab === 'loop') return (at % LOOP_PHASES === 2 ? 1700 : 1900) * (at >= 10 ? 0.75 : 1) + (last ? 2500 : 0);
  const step = FLOWS[tab].steps[at];
  if (step.long) return 7000;
  const base = step.spin === 'm' ? 3400 : step.spin ? 2800 : step.caption[1] ? 3400 : 2700;
  return base + (last ? 2000 : 0);
}

export function Hood({ tab, onTab, paused }) {
  const [at, setAt] = useState(0);
  // Wechselt bei jedem Schritt zwischen a und b, damit CSS-Animationen neu starten.
  const [turn, setTurn] = useState(0);
  const [playing, setPlaying] = useState(!calm());
  const go = (next) => {
    setAt(next);
    setTurn((t) => t + 1);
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

  const flow = FLOWS[tab];
  const [head, text] = caption(tab, safeAt);
  const suffix = turn % 2 ? 'a' : 'b';
  return (
    <main class="hood">
      <div class="hood-inner">
        <div class="hood-bar">
          <div role="group" aria-label="Animation wählen" class="hood-tabs">
            {TABS.map(([id, name]) => (
              <button type="button" key={id} aria-pressed={id === tab} onClick={() => (id === tab ? go(0) : onTab(id))} class="tab">
                {name}
              </button>
            ))}
          </div>
          <div class="hood-controls">
            <button type="button" class="button primary play" onClick={() => setPlaying(!playing)}>
              {playing ? 'Anhalten' : 'Abspielen'}
            </button>
            <button
              type="button"
              class="button"
              onClick={() => {
                setPlaying(false);
                go((safeAt + 1) % stepCount(tab));
              }}
            >
              Ein Schritt
            </button>
            <button type="button" class="button" onClick={() => go(0)}>
              Von vorn
            </button>
          </div>
        </div>
        <div class="hood-title">
          <h2>{flow ? flow.title : 'Wie aus einem Wort ein ganzer Text wird'}</h2>
          <span class="muted">{flow ? flow.intro : 'Immer nur das nächste Token, immer wieder.'}</span>
        </div>
        <p class="caption" aria-live={playing ? 'off' : 'polite'}>
          <strong>{head}</strong> {text}
        </p>
        <Stage height={flow ? 486 : 424}>{flow ? <Flow flow={flow} tab={tab} at={safeAt} suffix={suffix} /> : <Loop at={safeAt} suffix={suffix} />}</Stage>
      </div>
    </main>
  );
}

function caption(tab, at) {
  if (tab !== 'loop') return FLOWS[tab].steps[at].caption;
  const phase = at % LOOP_PHASES;
  if (phase !== 3) return LOOP_CAPTIONS[phase];
  const round = Math.floor(at / LOOP_PHASES);
  if (round === ROUNDS.length - 1) return ['Eins davon wird ausgewählt.', 'Auch das Ende ist eine Vorhersage: Bei [Stopp] hört das Programm auf.'];
  return ['Eins davon wird ausgewählt.', PICKS[round] ? 'Hier ist es nicht das wahrscheinlichste. Ein bisschen Zufall ist Absicht.' : 'Meistens das wahrscheinlichste, aber nicht immer.'];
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

const Box = ({ on, x, y, w, h, style, children }) => (
  <div class={`node ${on ? 'on' : ''}`} style={{ left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', ...style }}>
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

const Wheel = ({ on, size }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 74 74" fill="none" stroke={on ? 'var(--cta)' : 'var(--tmpl)'} stroke-width="8" stroke-linecap="round" class={`wheel ${on ? 'on' : ''}`}>
    <path d="M65 37A28 28 0 1 1 37 9" />
  </svg>
);

/** Ein Textstück wandert von einem Punkt über einen Zwischenpunkt zum Ziel. */
function Flying({ from, to, via, ms = 1800, scale = [1, 1, 1], suffix, style, class: cls = '', children }) {
  const mid = via ?? [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const px = (n) => n + 'px';
  return (
    <div
      aria-hidden="true"
      class={`flying ${cls}`}
      style={{
        '--x0': px(from[0]), '--y0': px(from[1]), '--xm': px(mid[0]), '--ym': px(mid[1]), '--x1': px(to[0]), '--y1': px(to[1]),
        '--s0': scale[0], '--sm': scale[1], '--s1': scale[2],
        animation: `fly-${suffix} ${ms}ms ease-in-out both`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

// Token für Token

const chipWidth = (t) => Math.round(t.length * 13.3 + 32);
const chipStyle = (t) => ({ width: chipWidth(t) + 'px' });
const appear = (suffix, ms) => ({ animation: `show-${suffix} .25s ${ms}ms both` });

function Loop({ at, suffix }) {
  const round = Math.floor(at / LOOP_PHASES);
  const phase = at % LOOP_PHASES;
  const options = ROUNDS[round];
  const pick = PICKS[round];
  const chosen = options[pick][0];
  const tokens = [...START_TOKENS, ...ROUNDS.slice(0, round).map((o, i) => o[PICKS[i]][0])];
  const end = tokens.reduce((x, t) => x + chipWidth(t) + 8, 22);
  return (
    <>
      <Box on={phase === 0 || phase === 4} x={0} y={0} w={1096} h={112} style={{ padding: '10px 19px' }}>
        <div class="tape-head">
          <span>Text bisher</span>
          <span>
            Runde {round + 1} von {ROUNDS.length}
          </span>
        </div>
        <div class="tape">
          {tokens.map((t, i) => (
            <span key={i} class="chip" style={chipStyle(t)}>
              {t}
            </span>
          ))}
          {phase === 4 && (
            <span key={`new-${round}`} class="chip new" style={{ ...chipStyle(chosen), ...appear(suffix, 1300) }}>
              {chosen}
            </span>
          )}
        </div>
      </Box>
      <span class="stage-label" style={{ left: '144px' }}>
        Der ganze Text geht hinein
      </span>
      <span class="stage-label" style={{ right: '172px' }}>
        Hinten anhängen
      </span>
      <Box on={phase < 2} x={0} y={226} w={220} h={198} style={{ alignItems: 'center', justifyContent: 'center' }}>
        <strong style={{ fontSize: '24px' }}>Modell</strong>
        <Wheel on={phase === 1} size={72} />
        <span>{phase === 0 ? 'liest den Text' : phase === 1 ? 'rechnet …' : 'wartet'}</span>
      </Box>
      <Box on={phase === 2 || phase === 3} x={334} y={226} w={410} h={198} style={{ gap: '14px' }}>
        <span class="muted">Nächstes Token, Beispielwerte</span>
        {options.map(([token, percent], i) => {
          const winner = phase > 2 && i === pick;
          return (
            <div key={i} class="prob" style={{ opacity: phase < 2 ? 0 : phase > 2 && !winner ? 0.5 : 1, fontWeight: winner ? 700 : 400 }}>
              <span class="mono token">{token}</span>
              <span class="bar">
                <span style={{ width: phase > 1 ? percent + '%' : 0, background: winner ? 'var(--cta)' : 'var(--sys)', transition: phase === 2 ? 'width .8s .5s' : 'none' }} />
              </span>
              <span class="value">{phase > 1 ? percent + ' %' : ''}</span>
            </div>
          );
        })}
      </Box>
      <Box on={phase >= 3} x={858} y={226} w={200} h={198} style={{ alignItems: 'center', justifyContent: 'center' }}>
        <span class="muted">Ausgewählt</span>
        <span class="chosen">
          {phase === 3 && (
            <span key={round} class="chip new" style={{ ...chipStyle(chosen), ...appear(suffix, 1300) }}>
              {chosen}
            </span>
          )}
        </span>
      </Box>
      <Arrow x={110} y={169} turn={90} on={phase === 0} />
      <Arrow x={277} y={325} on={phase === 2} />
      <Arrow x={801} y={325} on={phase === 3} />
      <Arrow x={958} y={169} turn={-90} on={phase === 4} />
      {phase === 0 && (
        <Flying suffix={suffix} class="pill mono" from={[Math.max(120, end / 2), 78]} via={[110, 150]} to={[110, 300]} scale={[1, 0.7, 0.45]} ms={1700}>
          {tokens.join(' ')}
        </Flying>
      )}
      {phase === 3 && (
        <Flying suffix={suffix} class="chip new lifted" from={[400, 286 + pick * 38]} to={[958, 340]} ms={1500} style={chipStyle(chosen)}>
          {chosen}
        </Flying>
      )}
      {phase === 4 && (
        <Flying suffix={suffix} class="chip new lifted" from={[958, 340]} via={[958, 110]} to={[end + chipWidth(chosen) / 2, 78]} ms={1500} style={chipStyle(chosen)}>
          {chosen}
        </Flying>
      )}
    </>
  );
}

// Abläufe mit Harness, Modell und Kasten

const POINT = { u: [95, 190], h: [540, 150], m: [993, 200], d: [540, 441], sS: [430, 400], sV: [650, 400] };
const VIA = { hm: [835, 160], mh: [835, 220], hu: [245, 220], hd: [480, 343], dh: [600, 343], mu: [540, 220] };

function Flow({ flow, tab, at, suffix }) {
  const step = flow.steps[at];
  const before = at > 0 ? flow.steps[at - 1].rows : '';
  const active = (station) => step.active.includes(station);
  const arrow = (name) => (step.arrows ?? []).includes(name);
  const isDocs = tab !== 'tools';
  const badge = step.stop ? 'Keine Quelle, keine Antwort' : step.badge;
  const [flying, from, to] = step.fly ?? [];
  const says = step.says ?? (arrow('hm') ? 'bekommt den Text' : 'wartet');

  return (
    <>
      <Box on={active('u')} x={0} y={70} w={190} h={246}>
        <strong class="node-name">Du</strong>
        <span class="bubble">{flow.user}</span>
        {step.done && (
          <span key="answer" class="bubble answer" style={step.fly?.[2] === 'u' ? appear(suffix, 1500) : {}}>
            {flow.answer}
          </span>
        )}
      </Box>

      <Box on={active('h')} x={300} y={0} w={480} h={flow.box ? 290 : 486} style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <strong class="node-name">Harness</strong>
        {badge ? <span class={`badge ${step.badge?.startsWith('Ohne') ? 'bad' : 'good'}`}>{badge}</span> : <span class="muted small">So sieht der Kontext gerade aus</span>}
      </Box>
      {!flow.box && (
        <>
          <span class="muted small" style={{ position: 'absolute', left: '322px', top: '322px' }}>
            Liegt im Harness bereit
          </span>
          <div class={`shelf ${step.rows === 'sq' ? 'on' : ''}`} style={{ left: '320px', '--kind': 'var(--sys)' }}>
            <strong>System-Prompt</strong>
            <span class="small">die Anweisungen</span>
          </div>
          <div class={`shelf ${(step.rows === 'svq' && before === 'sq') || step.toHistory ? 'on' : ''}`} style={{ left: '550px', '--kind': 'var(--hist)' }}>
            <strong>Verlauf</strong>
            <span class="small">{step.toHistory ? 'jetzt auch diese Runde' : 'das bisherige Gespräch'}</span>
          </div>
        </>
      )}
      {flow.box && (
        <Box on={active('d')} x={370} y={396} w={340} h={90} style={{ padding: '8px 14px', gap: '6px' }}>
          <div class="box-head">
            <strong>{flow.box}</strong>
            <Wheel on={step.spin === 'd'} size={26} />
          </div>
          <div class="box-items">
            {flow.items.map((name, i) => (
              <span
                key={name}
                class={`mono item ${isDocs && step.hit && i === (flow.hitItem ?? 1) ? 'hit' : ''}`}
                style={{ opacity: isDocs || (step.items ?? 0) > i ? 1 : 0, animation: isDocs && step.spin === 'd' ? `scan 1.2s ${i * 0.35}s infinite` : 'none' }}
              >
                {name}
              </span>
            ))}
          </div>
        </Box>
      )}

      <Box on={active('m')} x={890} y={75} w={206} h={230} style={{ alignItems: 'center', textAlign: 'center' }}>
        <strong class="node-name">Modell</strong>
        <Wheel on={step.spin === 'm'} size={72} />
        <span key={at} class={`says ${step.says ? 'speaking' : 'muted'} ${step.bad ? 'bad' : ''}`}>
          {says.split(' ').map((w, i) => (
            <span key={i} style={step.says ? appear(suffix, 700 + i * 380) : {}}>
              {w}{' '}
            </span>
          ))}
        </span>
      </Box>

      {Object.entries(flow.rows).map(([key, [kind, name, text, origin]]) => {
        const i = step.rows.indexOf(key);
        const fresh = i >= 0 && !before.includes(key);
        const y = 52 + Math.max(0, i) * 56;
        return (
          <div
            key={key}
            class={`row ${fresh ? 'fresh' : ''}`}
            style={{
              top: y + 'px', opacity: i >= 0 ? 1 : 0, '--kind': `var(--${kind})`,
              '--x0': POINT[origin][0] - 540 + 'px', '--y0': POINT[origin][1] - y - 24 + 'px',
              animation: fresh ? `rise-${suffix} 1.7s ease-in-out both` : 'none',
            }}
          >
            <strong>{name}</strong>
            <span>{text}</span>
          </div>
        );
      })}

      <Arrow x={245} y={160} on={arrow('uh')} />
      <Arrow x={245} y={220} turn={180} on={arrow('hu')} />
      <Arrow x={835} y={160} on={arrow('hm')} />
      <Arrow x={835} y={220} turn={180} on={arrow('mh')} />
      {flow.box && <Arrow x={480} y={343} turn={90} on={arrow('dn')} />}
      {flow.box && <Arrow x={600} y={343} turn={-90} on={arrow('up')} />}

      {flying === 'pack' && (
        <Flying suffix={suffix} class="pack" from={POINT[from]} via={VIA[from + to]} to={POINT[to]} scale={[1, 1, 0.5]} ms={1900}>
          {[...step.rows].map((r) => (
            <span key={r} style={{ background: `var(--${flow.rows[r][0]})` }} />
          ))}
        </Flying>
      )}
      {flying && flying !== 'pack' && (
        <Flying suffix={suffix} class="pill" from={POINT[from]} via={VIA[from + to]} to={POINT[to]}>
          {flying === 'ans' ? flow.answer : flying}
        </Flying>
      )}
    </>
  );
}
