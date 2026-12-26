import { useEffect, useRef, useState } from 'preact/hooks';
import { TEXT_TYPES, allowFolder, canLinkFolder, forgetFolder, linkFolder, readDocument, readLinkedFolder, readPickedFolder, savedFolder } from '../engine/files.js';
import { EXAMPLES, PROMPTS, SAMPLE_FOLDER } from '../sample/index.js';
import { ICONS, Icon, Spinner, Switch } from '../ui/bits.jsx';

const Help = ({ label, onClick }) => (
  <button type="button" class="help" title={label} aria-label={label} onClick={onClick}>
    <span>?</span>
  </button>
);

export function ChatPane({ session, onExplain }) {
  const s = session.state;
  const locked = !!s.run;
  const toggle = (key) => (value) => session.change({ [key]: value });

  return (
    <section class="pane chat" aria-label="Chat">
      <div class="chat-head">
        <div class="line">
          <h2>Chat</h2>
          <label for="prompt">System-Prompt</label>
          <span class="select">
            <select id="prompt" value={s.promptId} disabled={locked} onChange={(e) => session.pickPrompt(e.currentTarget.value)}>
              {PROMPTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <Icon d={ICONS.down} size={14} box={14} width={2} />
          </span>
          {s.promptId !== 'none' && (
            <button type="button" class="link" onClick={() => session.set({ editing: !s.editing })}>
              {s.editing ? 'Fertig' : 'Bearbeiten'}
            </button>
          )}
          <button type="button" class="link push" onClick={() => session.reset()}>
            Neuer Chat
          </button>
        </div>
        {s.editing && s.promptId !== 'none' && (
          <textarea class="prompt-edit" aria-label="System-Prompt bearbeiten" rows="3" maxLength={2000} disabled={locked} value={s.system} onInput={(e) => session.change({ system: e.currentTarget.value })} />
        )}
        <div class="line switches">
          <Switch on={s.wikipedia} onChange={toggle('wikipedia')} disabled={locked}>
            Wikipedia
          </Switch>
          <Switch on={s.history} onChange={toggle('history')} disabled={locked}>
            Verlauf
          </Switch>
          <span class="with-help">
            <Switch on={s.grounding} onChange={toggle('grounding')} disabled={locked}>
              Nur mit Quelle
            </Switch>
            <Help label="Was ist Grounding?" onClick={() => onExplain('grounding')} />
          </span>
          <span class="with-help">
            <Switch on={s.spotlighting} onChange={toggle('spotlighting')} disabled={locked}>
              Fremdes markieren
            </Switch>
            <Help label="Was ist Spotlighting?" onClick={() => onExplain('spotlighting')} />
          </span>
        </div>
      </div>

      <Messages session={session} />

      <div class="composer">
        {s.error && (
          <p class="error" role="alert">
            {s.error}
          </p>
        )}
        <div class="examples">
          {EXAMPLES.map((e) => (
            <button type="button" key={e.q} disabled={locked} onClick={() => session.pickExample(e)}>
              {e.q}
            </button>
          ))}
        </div>
        <Question session={session} />
        <div class="line">
          <Switch on={s.step} onChange={toggle('step')} disabled={locked}>
            Schritt für Schritt
          </Switch>
          <span class="muted">{s.step ? 'Nach dem Senden hält die App vor jedem Schritt an.' : 'Die Antwort kommt sofort, ohne Zwischenstopps.'}</span>
        </div>
      </div>
    </section>
  );
}

function Messages({ session }) {
  const { messages, run } = session.state;
  // column-reverse hält die Ansicht beim neuesten Beitrag.
  return (
    <div class="messages" tabIndex={0} role="log" aria-label="Gespräch">
      <div>
        {!messages.length && <p class="muted">Stell eine Frage oder nimm eines der Beispiele unten. Rechts siehst du, was daraus für das Modell wird.</p>}
        {messages.map((m, i) => (
          <div key={i} class={`message ${m.role}`}>
            {m.text}
            {m.meta && <div class="meta">{m.meta}</div>}
          </div>
        ))}
        {run && !run.done && (
          <div class="message assistant">
            {run.stage === 'answer' && run.answer}
            {run.busy ? (
              <div class="meta waiting">
                <Spinner />
                {run.stage === 'answer' ? 'Das Modell schreibt …' : run.stage === 'search' && session.hasSearch ? 'Die App sucht …' : 'Die App stellt den Kontext zusammen …'}
              </div>
            ) : (
              <div class="meta">Rechts geht es Schritt für Schritt weiter.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Question({ session }) {
  const s = session.state;
  const locked = !!s.run;
  const filePicker = useRef();
  const answering = s.run?.stage === 'answer' && s.run.busy;

  const attach = async (e) => {
    const [file] = e.currentTarget.files;
    e.currentTarget.value = '';
    if (!file) return;
    try {
      session.change({ attachment: await readDocument(file) });
    } catch (err) {
      session.set({ error: err.message });
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        session.send();
      }}
    >
      <div class="question">
        {s.attachment && (
          <div class="attachment">
            <strong>{s.attachment.name}</strong>
            <span class="muted">geht immer ganz mit</span>
            <button type="button" disabled={locked} aria-label="Dokument entfernen" onClick={() => session.change({ attachment: null })}>
              ×
            </button>
          </div>
        )}
        <textarea
          aria-label="Deine Frage"
          placeholder="Frag etwas"
          rows="3"
          maxLength={2000}
          value={s.draft}
          disabled={locked}
          onInput={(e) => session.change({ draft: e.currentTarget.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
              e.preventDefault();
              session.send();
            }
          }}
        />
        <div class="line">
          <input ref={filePicker} type="file" accept={TEXT_TYPES.join(',')} hidden onChange={attach} />
          <button type="button" class="button small-button" disabled={locked || !!s.attachment} title="Ein Textdokument anhängen" onClick={() => filePicker.current.click()}>
            <Icon d={ICONS.clip} size={18} box={24} width={2} />
            Dokument
          </button>
          <span class="muted small grow">{s.attachment ? 'Mehr als eins geht nicht' : 'Eins, nur Text (.txt, .md, .json, .csv)'}</span>
          {answering ? (
            <button type="button" class="button small-button" onClick={() => session.stop()}>
              Anhalten
            </button>
          ) : (
            <button type="submit" class="button primary small-button" disabled={locked || !s.draft.trim()}>
              Senden
            </button>
          )}
        </div>
      </div>
      <Folder session={session} />
    </form>
  );
}

function Folder({ session }) {
  const s = session.state;
  const { folder } = s;
  const locked = !!s.run;
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(null);
  const bar = useRef();
  const picker = useRef();

  useEffect(() => {
    savedFolder().then(async (f) => {
      if (f?.allowed) use(await readLinkedFolder(f.handle).catch(() => null));
      else setSaved(f?.handle ?? null);
    });
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e) => (e.type === 'keydown' ? e.key === 'Escape' : !bar.current.contains(e.target)) && setOpen(false);
    addEventListener('pointerdown', close);
    addEventListener('keydown', close);
    return () => {
      removeEventListener('pointerdown', close);
      removeEventListener('keydown', close);
    };
  }, [open]);

  const use = (f) => f && session.change({ folder: f, searchFolder: true });
  const run = (action) => async () => {
    setOpen(false);
    try {
      await action();
    } catch {
      session.set({ error: 'Der Ordner lässt sich nicht lesen.' });
    }
  };
  const pick = run(async () => (canLinkFolder() ? use(await linkFolder()) : picker.current.click()));
  const reconnect = run(async () => {
    if (await allowFolder(saved)) {
      use(await readLinkedFolder(saved));
      setSaved(null);
    }
  });
  const remove = run(async () => {
    if (folder.handle) await forgetFolder();
    session.change({ folder: null });
  });

  const count = folder?.files.length ?? 0;
  const hint = !folder ? 'zum Durchsuchen' : [`${count} ${count === 1 ? 'Datei' : 'Dateien'}`, folder.skipped && `${folder.skipped} übersprungen`, !s.searchFolder && 'ausgeschaltet'].filter(Boolean).join(', ');

  return (
    <div class="folder" ref={bar}>
      <button type="button" class="folder-name" aria-expanded={open} disabled={locked} onClick={() => setOpen(!open)}>
        <Icon d={ICONS.folder} />
        <strong>{folder ? folder.name : 'Ordner hinzufügen'}</strong>
        <Icon d={ICONS.down} size={12} box={14} width={2} />
      </button>
      <span class="muted grow" title={folder?.skipped ? 'Übersprungen: andere Formate, Dateien über 1 MB und alles ab der 200. Datei' : undefined}>
        {hint}
      </span>
      {folder && (
        <Switch on={s.searchFolder} onChange={(searchFolder) => session.change({ searchFolder })} disabled={locked}>
          Durchsuchen
        </Switch>
      )}
      <input ref={picker} type="file" webkitdirectory multiple hidden onChange={async (e) => use(await readPickedFolder(e.currentTarget.files))} />
      {open && (
        <div class="menu">
          {saved && (
            <button type="button" onClick={reconnect}>
              „{saved.name}“ wieder verbinden
            </button>
          )}
          <button type="button" onClick={pick}>
            {folder ? 'Anderen Ordner wählen' : 'Ordner wählen'}
          </button>
          {!folder?.sample && (
            <button type="button" onClick={run(async () => use(SAMPLE_FOLDER))}>
              Beispielordner nehmen
            </button>
          )}
          {folder && (
            <button type="button" onClick={remove}>
              Ordner entfernen
            </button>
          )}
        </div>
      )}
    </div>
  );
}
