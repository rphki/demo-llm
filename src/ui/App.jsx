import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import { APP_NAME, MODEL_NAME } from '../config.js';
import { ChatPane } from '../chat/ChatPane.jsx';
import { ContextPane } from '../chat/ContextPane.jsx';
import { Session } from '../chat/session.js';
import { createDemoModel, demoWikipedia } from '../engine/demo.js';
import { rememberLoaded } from '../engine/device.js';
import { readLinkedFolder } from '../engine/files.js';
import { createModel } from '../engine/model.js';
import { searchWikipedia } from '../engine/wikipedia.js';
import { Hood, TABS } from '../hood/Hood.jsx';
import { About } from './About.jsx';
import { Brand, ICONS, Icon, Logo } from './bits.jsx';
import { Start } from './Start.jsx';

// Jede Animation hat eine eigene Adresse, etwa #unter-der-haube/rag.
const HOOD = 'unter-der-haube';
function readHash() {
  const [page, tab] = location.hash.slice(1).split('/');
  return { hood: page === HOOD, tab: TABS.some(([id]) => id === tab) ? tab : 'loop' };
}

const loadError = (e) =>
  /quota|storage/i.test(`${e.name} ${e.message}`)
    ? 'Der Speicherplatz im Browser reicht nicht für das Modell.'
    : /fetch|network/i.test(`${e.name} ${e.message}`)
      ? 'Der Download ist abgebrochen. Prüfe die Verbindung und versuch es noch einmal, Geladenes bleibt erhalten.'
      : `Das Modell ließ sich nicht starten. Meldung: ${e.message}`;

export function App() {
  const [route, setRoute] = useState(readHash);
  const [about, setAbout] = useState(false);
  const [light, setLight] = useState(() => localStorage.getItem('light') === '1');
  const [loading, setLoading] = useState(null);
  const [error, setError] = useState('');
  const [session, setSession] = useState(null);
  const [, redraw] = useReducer((n) => n + 1, 0);
  const lastTab = useRef(route.tab);
  if (route.hood) lastTab.current = route.tab;

  useEffect(() => {
    const update = () => setRoute(readHash());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  useEffect(() => session?.subscribe(redraw), [session]);
  const toggleLight = () => {
    document.documentElement.classList.toggle('light', !light);
    localStorage.setItem('light', light ? '0' : '1');
    setLight(!light);
  };

  const showHood = (tab = lastTab.current) => (location.hash = `${HOOD}/${tab}`);
  const showChat = () => (location.hash = '');

  const startSession = (model) => {
    const next = new Session({ model, searchWikipedia: model.demo ? demoWikipedia : searchWikipedia, readLinkedFolder });
    setSession(next);
    if (import.meta.env.DEV) window.session = next;
  };
  const load = async ({ modelId }) => {
    setError('');
    setLoading({ progress: 0 });
    // Bei jedem Paket eine Meldung, der Balken soll nie zurückspringen.
    const model = createModel({ onProgress: ({ progress }) => setLoading((l) => ({ progress: Math.max(l?.progress ?? 0, progress) })) });
    try {
      await model.load(modelId);
      rememberLoaded(modelId);
      navigator.storage?.persist?.();
      startSession(model);
    } catch (e) {
      model.dispose();
      setError(loadError(e));
    }
    setLoading(null);
  };

  const status = session?.model.demo ? 'Beispiel ohne Modell, die Antworten sind vorbereitet' : session ? `${MODEL_NAME}, läuft in deinem Browser` : '';
  const showStart = !route.hood && !session;

  return (
    <div class="app">
      <header>
        <h1>
          <button type="button" class="brand-button" title={`Über ${APP_NAME}`} aria-label={`Über ${APP_NAME}`} onClick={() => setAbout(true)}>
            <Logo size={46} />
            <Brand />
          </button>
        </h1>
        <nav aria-label="Ansicht">
          <button type="button" aria-pressed={!route.hood} onClick={showChat}>
            Chat
          </button>
          <button type="button" aria-pressed={route.hood} onClick={() => showHood()}>
            Unter der Haube
          </button>
        </nav>
        <span class="muted grow status">
          {status}
          {session?.model.demo && (
            <button
              type="button"
              class="link"
              onClick={() => {
                setSession(null);
                showChat();
              }}
            >
              Zum Start
            </button>
          )}
        </span>
        <button type="button" class="button" onClick={toggleLight}>
          <Icon d={ICONS.contrast} />
          {light ? 'Dunkel' : 'Hell'}
        </button>
        <button type="button" class="button" onClick={() => setAbout(true)}>
          <Icon d={ICONS.info} />
          Über dieses Programm
        </button>
      </header>
      {route.hood && <Hood tab={route.tab} onTab={showHood} paused={about} />}
      {showStart && <Start loading={loading} error={error} onLoad={load} onDemo={() => startSession(createDemoModel())} onHood={() => showHood()} />}
      {session && (
        <div class="split" hidden={route.hood}>
          <ChatPane session={session} onExplain={showHood} />
          <ContextPane session={session} onExplain={showHood} />
        </div>
      )}
      {about && <About onClose={() => setAbout(false)} />}
    </div>
  );
}
