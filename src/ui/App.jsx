import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import { APP_NAME } from '../config.js';
import { ChatPane } from '../chat/ChatPane.jsx';
import { ContextPane } from '../chat/ContextPane.jsx';
import { Session } from '../chat/session.js';
import { checkDevice, isMobile } from '../engine/device.js';
import { readLinkedFolder } from '../engine/files.js';
import { createModel } from '../engine/model.js';
import { downloadedModels, isLost, rememberLoaded, saveChoice, savedChoice, smallerModel, webllmId } from '../engine/models.js';
import { createServerModel } from '../engine/server.js';
import { findArticles, readArticles } from '../engine/wikipedia.js';
import { Hood } from '../hood/Hood.jsx';
import { lang, setLang, t } from '../i18n/index.js';
import { About } from './About.jsx';
import { Brand, ICONS, Icon, Logo, Switch, Tip } from './bits.jsx';
import { Models } from './Models.jsx';
import { Start } from './Start.jsx';

// Jede Animation hat eine eigene Adresse, etwa #unter-der-haube/rag oder #under-the-hood/rag.
const HOOD = { de: 'unter-der-haube', en: 'under-the-hood' };
const MOBILE = isMobile(navigator);

function readHash() {
  const [page, tab] = location.hash.slice(1).split('/');
  return { hood: Object.values(HOOD).includes(page), tab: Object.hasOwn(t.tabs, tab ?? '') ? tab : 'loop' };
}

const loadError = (e, info) =>
  isLost(e)
    ? t.errorLost(smallerModel(info)?.name)
    : /quota|storage/i.test(`${e.name} ${e.message}`)
    ? t.errorSpace
    : /fetch|network/i.test(`${e.name} ${e.message}`)
      ? t.errorNetwork
      : t.errorStart(e.message);

export function App() {
  const [route, setRoute] = useState(readHash);
  const [about, setAbout] = useState(false);
  const [picking, setPicking] = useState(false);
  const [device, setDevice] = useState(null);
  const [choice, setChoice] = useState(savedChoice);
  const running = useRef(null);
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
  useEffect(() => void (MOBILE || checkDevice().then(setDevice)), []);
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

  /** Startet ein Modell. Das bisherige wird vorher beendet, sonst reicht der Grafikspeicher oft nicht für beide. */
  const start = async (info) => {
    const cached = info.source === 'server' || (await downloadedModels(device.f16)).includes(info);
    setLoading({ model: info, cached, progress: 0 });
    running.current?.dispose();
    const model =
      info.source === 'server'
        ? createServerModel(info)
        : // Bei jedem Paket eine Meldung, der Balken soll nie zurückspringen.
          createModel({ onProgress: ({ progress }) => setLoading((l) => l && { ...l, progress: Math.max(l.progress, progress) }) });
    running.current = model;
    try {
      const id = info.source === 'server' ? info.id : webllmId(info, device.f16);
      await model.load(id).catch((e) => {
        if (!isLost(e)) throw e;
        return model.restart();
      });
      if (info.source === 'browser') {
        rememberLoaded(id);
        navigator.storage?.persist?.();
      }
      return model;
    } catch (e) {
      model.dispose();
      throw e;
    } finally {
      setLoading(null);
    }
  };
  const choose = async (info) => {
    const before = session?.state.info;
    setError('');
    try {
      const model = await start(info);
      saveChoice(info);
      setChoice(info);
      setPicking(false);
      if (session) return session.setModel(model, info);
      const next = new Session({ model, info, wikipedia: { find: findArticles, read: readArticles }, readLinkedFolder });
      setSession(next);
      if (import.meta.env.DEV) window.session = next;
    } catch (e) {
      if (e.name !== 'AbortError') setError(loadError(e, info));
      if (!before) return;
      // Zurück zum vorigen Modell. Klappt auch das nicht, geht es auf der Startseite weiter.
      await start(before).then(
        (model) => session.setModel(model, before),
        () => setSession(null),
      );
    }
  };

  const hood = route.hood && !MOBILE;

  return (
    <div class="app">
      <header>
        <h1>
          <button type="button" class="brand-button" title={t.aboutApp(APP_NAME)} aria-label={APP_NAME} onClick={() => setAbout(true)}>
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
        <span class="grow status">
          {session && (
            <button type="button" class="model-button" title={t.chooseModel} onClick={() => setPicking(true)}>
              <strong>{session.state.info.name}</strong>
              <span class="muted">{t.runsOn[session.state.info.source]}</span>
              <Icon d={ICONS.down} size={12} box={14} width={2} />
            </button>
          )}
          {session && !hood && (
            <>
              <Tip title={t.thinking} text={t.tips.thinking} footer={!session.state.info.thinks && t.thinkingImpossible}>
                <Switch
                  on={session.state.thinking && session.state.info.thinks}
                  onChange={(thinking) => session.change({ thinking })}
                  disabled={!!session.state.run || !session.state.info.thinks}
                >
                  {t.thinking}
                </Switch>
              </Tip>
              {['grounding', 'spotlighting'].map((id) => (
                <Tip key={id} title={t[id]} text={t.tips[id]} link={id === 'spotlighting' && { href: 'https://arxiv.org/abs/2403.14720', name: t.tips.spotlightingStudy }} action={t.asAnimation} onAction={() => showHood(id)}>
                  <Switch on={session.state[id]} onChange={(on) => session.change({ [id]: on })} disabled={!!session.state.run}>
                    {t[id]}
                  </Switch>
                </Tip>
              ))}
            </>
          )}
        </span>
        <button type="button" class="header-link about-link" onClick={() => setAbout(true)}>
          {t.aboutApp(APP_NAME)}
        </button>
        <button type="button" class="header-link language" lang={lang === 'de' ? 'en' : 'de'} aria-label={t.otherLanguage} onClick={toggleLang}>
          {lang === 'de' ? 'EN' : 'DE'}
        </button>
      </header>
      {hood && <Hood tab={route.tab} onTab={showHood} paused={about || picking} />}
      {!hood && !session && <Start mobile={MOBILE} device={device} model={choice} loading={loading} error={error} onLoad={choose} onModels={() => setPicking(true)} onHood={() => showHood()} />}
      {session && (
        <div class="split" hidden={hood}>
          <ChatPane session={session} />
          <ContextPane session={session} onExplain={showHood} />
        </div>
      )}
      {picking && (
        <Models
          device={device}
          active={session?.state.info}
          loading={loading}
          error={error}
          locked={!!session?.state.run}
          onChoose={choose}
          onCancel={() => running.current.dispose()}
          onClose={() => {
            setPicking(false);
            setError('');
          }}
        />
      )}
      {about && <About onClose={() => setAbout(false)} />}
    </div>
  );
}
