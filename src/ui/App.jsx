import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import { APP_NAME, MODEL_NAME } from '../config.js';
import { ChatPane } from '../chat/ChatPane.jsx';
import { ContextPane } from '../chat/ContextPane.jsx';
import { Session } from '../chat/session.js';
import { isMobile, rememberLoaded } from '../engine/device.js';
import { readLinkedFolder } from '../engine/files.js';
import { createModel } from '../engine/model.js';
import { searchWikipedia } from '../engine/wikipedia.js';
import { Hood } from '../hood/Hood.jsx';
import { lang, setLang, t } from '../i18n/index.js';
import { About } from './About.jsx';
import { Brand, ICONS, Icon, Logo } from './bits.jsx';
import { Start } from './Start.jsx';

// Jede Animation hat eine eigene Adresse, etwa #unter-der-haube/rag oder #under-the-hood/rag.
const HOOD = { de: 'unter-der-haube', en: 'under-the-hood' };
const MOBILE = isMobile(navigator);

function readHash() {
  const [page, tab] = location.hash.slice(1).split('/');
  return { hood: Object.values(HOOD).includes(page), tab: Object.hasOwn(t.tabs, tab ?? '') ? tab : 'loop' };
}

const loadError = (e) =>
  /quota|storage/i.test(`${e.name} ${e.message}`)
    ? t.errorSpace
    : /fetch|network/i.test(`${e.name} ${e.message}`)
      ? t.errorNetwork
      : t.errorStart(e.message);

export function App() {
  const [route, setRoute] = useState(readHash);
  const [about, setAbout] = useState(false);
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
  const showHood = (tab = lastTab.current) => (location.hash = `${HOOD[lang]}/${tab}`);
  const toggleLang = () => {
    const next = lang === 'de' ? 'en' : 'de';
    if (session) session.setLanguage(next);
    else setLang(next);
    // Eine Vorgabe in der Adresse (?lang=en) gilt nach dem Umschalten nicht mehr.
    history.replaceState(null, '', location.pathname + (route.hood ? `#${HOOD[next]}/${route.tab}` : ''));
    redraw();
  };
  const showChat = () => (location.hash = '');

  const startSession = (model) => {
    const next = new Session({ model, searchWikipedia, readLinkedFolder });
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


  const hood = route.hood && !MOBILE;

  return (
    <div class="app">
      <header>
        <h1>
          <button type="button" class="brand-button" title={t.aboutApp(APP_NAME)} aria-label={t.aboutApp(APP_NAME)} onClick={() => setAbout(true)}>
            <Logo size={46} />
            <Brand />
          </button>
        </h1>
        {!MOBILE && (
        <nav aria-label={t.viewLabel}>
          <button type="button" aria-pressed={!route.hood} onClick={showChat}>
            {t.chat}
          </button>
          <button type="button" aria-pressed={route.hood} onClick={() => showHood()}>
            {t.hood}
          </button>
        </nav>
        )}
        <span class="muted grow status">{session && t.statusModel(MODEL_NAME)}</span>
        <button type="button" class="button" lang={lang === 'de' ? 'en' : 'de'} onClick={toggleLang}>
          {lang === 'de' ? 'English' : 'Deutsch'}
        </button>
        <button type="button" class="button" onClick={() => setAbout(true)}>
          <Icon d={ICONS.info} />
          {t.about}
        </button>
      </header>
      {hood && <Hood tab={route.tab} onTab={showHood} paused={about} />}
      {!hood && !session && <Start mobile={MOBILE} loading={loading} error={error} onLoad={load} onHood={() => showHood()} />}
      {session && (
        <div class="split" hidden={hood}>
          <ChatPane session={session} onExplain={showHood} />
          <ContextPane session={session} onExplain={showHood} />
        </div>
      )}
      {about && <About onClose={() => setAbout(false)} />}
    </div>
  );
}
