import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { TEXT_TYPES, allowFolder, canLinkFolder, forgetFolder, linkFolder, readDocument, readLinkedFolder, readPickedFolder, savedFolder } from '../engine/files.js';
import { sourcesOf } from '../engine/context.js';
import { lastSentence } from '../engine/thinking.js';
import { num, t } from '../i18n/index.js';
import { prompts } from './prompts.js';
import { Markdown } from '../ui/Markdown.jsx';
import { SourceLink } from '../ui/SourceLink.jsx';
import { ICONS, Icon, Sparks, Spinner, Switch, Tip } from '../ui/bits.jsx';

export function ChatPane({ session }) {
  const s = session.state;
  const locked = !!s.run;
  const [editing, setEditing] = useState(false);

  return (
    <section class="pane chat" aria-label={t.chat}>
      <div class="chat-head">
        <div class="line">
          <h2>{t.chat}</h2>
          <Tip title={`${t.systemPrompt}: ${prompts().find((p) => p.id === s.promptId).name}`} text={s.system} footer={t.clickToChange}>
            <button type="button" class="action prompt-button" aria-label={t.editPrompt} disabled={locked} onClick={() => setEditing(true)}>
              <Icon d={ICONS.prompt} size={26} box={24} width={1.5} />
            </button>
          </Tip>
        </div>
        <div class="line switches">
          <div class="levels" role="group" aria-label={t.wikipedia}>
            <Tip title={t.wikipedia} text={t.tips.wikipedia} footer={t.tips.wikipediaMore}>
              <span>{t.wikipedia}:</span>
            </Tip>
            <div class="segments">
              {Object.entries(t.wikipediaLevels).map(([level, [name, text]]) => (
                <Tip key={level} title={`${t.wikipedia}: ${name}`} text={text}>
                  <button type="button" aria-pressed={s.wikipedia === level} disabled={locked} onClick={() => session.change({ wikipedia: level })}>
                    {name}
                  </button>
                </Tip>
              ))}
            </div>
          </div>
          <Tip title={t.history} text={t.tips.history}>
            <Switch on={s.history} onChange={(history) => session.change({ history })} disabled={locked}>
              {t.history}
            </Switch>
          </Tip>
        </div>
        <button type="button" class="link" onClick={() => session.reset()}>
          {t.newChat}
        </button>
      </div>

      <Messages session={session} />

      <div class="composer">
        {s.error && (
          <p class="error" role="alert">
            {s.error}
          </p>
        )}
        <Question session={session} />
      </div>
      {editing && <SystemPrompt session={session} onClose={() => setEditing(false)} />}
    </section>
  );
}

/** Fenster zum Wählen und Ändern des System-Prompts. Änderungen gelten sofort. */
function SystemPrompt({ session, onClose }) {
  const s = session.state;
  const dialog = useRef();
  useEffect(() => dialog.current.showModal(), []);
  return (
    <dialog ref={dialog} class="models prompt-dialog" aria-label={t.systemPrompt} onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
      <div>
        <div class="line between">
          <h2>{t.systemPrompt}</h2>
          <button type="button" class="link" onClick={() => dialog.current.close()}>
            {t.close}
          </button>
        </div>
        <span class="select">
          <select aria-label={t.pickPrompt} value={s.promptId} onChange={(e) => session.pickPrompt(e.currentTarget.value)}>
            {prompts().map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <Icon d={ICONS.down} size={14} box={14} width={2} />
        </span>
        {s.promptId !== 'none' && (
          <textarea class="prompt-edit" aria-label={t.editPrompt} rows="6" maxLength={2000} value={s.system} onInput={(e) => session.change({ system: e.currentTarget.value })} />
        )}
      </div>
    </dialog>
  );
}

const Sources = ({ sources }) => (
  <div class="meta">
    {t.sources}{' '}
    {sources.map((s, i) => (
      <Fragment key={s.title}>
        {i > 0 && ', '}
        <SourceLink source={s}>{s.kind === 'hits' ? `WP: ${s.name}` : s.title}</SourceLink>
      </Fragment>
    ))}
  </div>
);

function Messages({ session }) {
  const { messages, run } = session.state;
  // Beim neu Generieren entsteht die Antwort mitten im Gespräch.
  const split = run && !run.done ? run.before.length + 1 : messages.length;
  const show = (m, i) => <Message key={i} session={session} index={i} message={m} question={messages[i - 1]?.text} />;
  // column-reverse hält die Ansicht beim neuesten Beitrag.
  return (
    <div class="messages" tabIndex={0} role="log" aria-label={t.conversation}>
      <div>
        {!messages.length && <p class="muted">{t.empty}</p>}
        {messages.slice(0, split).map((m, i) => show(m, i))}
        {run && !run.done && (
          <div class="message assistant">
            {run.thinkingNow && <p class="thinking-line">{lastSentence(run.thinking)}</p>}
            {run.stage === 'answer' && <Markdown text={run.answer} sources={sourcesOf(run.parts)} />}
            {run.busy ? (
              <div class="meta waiting">
                {!run.restarting && (run.stage === 'answer' || run.modelWorks) ? <Sparks on cols={7} rows={3} /> : <Spinner />}
                {run.restarting ? t.restarting : run.thinkingNow ? t.thinkingNow : run.stage === 'answer' ? t.writing : run.stage === 'search' && session.hasSearch ? run.status || t.searching : t.preparing}
              </div>
            ) : (
              <div class="meta">{t.continueRight}</div>
            )}
          </div>
        )}
        {messages.slice(split).map((m, i) => show(m, i + split))}
      </div>
    </div>
  );
}

function Message({ session, index, message: m, question }) {
  const { run } = session.state;
  if (m.role === 'user')
    return (
      <div class="message-user">
        <div class="message user">{m.text}</div>
        <div class="actions">
          <button type="button" class="action" title={t.regenerateTitle} aria-label={t.regenerate} disabled={!!run} onClick={() => session.regenerate(index)}>
            <Icon d={ICONS.again} size={18} box={24} width={2} />
          </button>
          <Copy session={session} icon={ICONS.copy} label={t.copyQuestion} text={m.text} />
        </div>
      </div>
    );
  return (
    <div class="message assistant">
      {m.thinkingTokens > 0 && (
        <button type="button" class="thought" onClick={() => session.set(run ? { tab: 'thinking' } : { viewing: session.recordOf(index), tab: 'thinking' })}>
          {t.showThinking(num(m.thinkingTokens))}
        </button>
      )}
      <Markdown text={m.text} sources={m.sources} />
      {m.sources?.length > 0 && <Sources sources={m.sources} />}
      {m.note && <div class="meta">{m.note}</div>}
      <div class="actions">
        <Copy session={session} icon={ICONS.copy} label={t.copyAnswer} text={m.text} />
        <Copy session={session} icon={ICONS.talk} label={t.copyBoth} text={t.questionAndAnswer(question, m.text)} />
        <span class="tokens-used">{m.meta}</span>
      </div>
    </div>
  );
}

/** Kopiert einen Text. Der Haken zeigt kurz, dass es geklappt hat. */
function Copy({ session, icon, label, text }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => navigator.clipboard.writeText(text).then(
    () => setCopied(true),
    () => session.set({ error: t.copyFailed }),
  );
  return (
    <button type="button" class={`action ${copied ? 'done' : ''}`} title={copied ? t.copied : label} aria-label={label} onClick={copy}>
      <Icon d={copied ? ICONS.check : icon} size={18} box={24} width={2} />
    </button>
  );
}

function Question({ session }) {
  const s = session.state;
  const locked = !!s.run;
  const filePicker = useRef();
  const stoppable = s.run?.busy && (s.run.restarting || s.run.stage === 'answer' || (s.run.stage === 'search' && s.wikipedia === 'agentic'));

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
            <span class="muted">{t.attachment}</span>
            <button type="button" disabled={locked} aria-label={t.removeDocument} onClick={() => session.change({ attachment: null })}>
              ×
            </button>
          </div>
        )}
        <textarea
          aria-label={t.question}
          placeholder={t.placeholder}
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
          <button type="button" class="button small-button" disabled={locked || !!s.attachment} title={t.attachTitle} onClick={() => filePicker.current.click()}>
            <Icon d={ICONS.clip} size={18} box={24} width={2} />
            {t.attach}
          </button>
          <span class="muted small grow">{s.attachment ? t.attachFull : t.attachOne}</span>
          {stoppable ? (
            <button type="button" class="button small-button" onClick={() => session.stop()}>
              {t.stop}
            </button>
          ) : (
            <button type="submit" class="button primary small-button" disabled={locked || !s.draft.trim()}>
              {t.send}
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
      session.set({ error: t.folderUnreadable });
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
  const hint = !folder ? t.toSearch : [t.files(count), folder.partial ? t.partial : folder.skipped && t.skipped(folder.skipped), !s.searchFolder && t.switchedOff].filter(Boolean).join(', ');

  return (
    <div class="folder" ref={bar}>
      <button type="button" class="folder-name" aria-expanded={open} disabled={locked} onClick={() => setOpen(!open)}>
        <Icon d={ICONS.folder} />
        <strong>{folder ? folder.name : t.addFolder}</strong>
        <Icon d={ICONS.down} size={12} box={14} width={2} />
      </button>
      <span class="muted grow" title={folder?.skipped || folder?.partial ? t.skippedTitle : undefined}>
        {hint}
      </span>
      {folder && (
        <Switch on={s.searchFolder} onChange={(searchFolder) => session.change({ searchFolder })} disabled={locked}>
          {t.searchFolder}
        </Switch>
      )}
      <input ref={picker} type="file" webkitdirectory multiple hidden onChange={async (e) => use(await readPickedFolder(e.currentTarget.files))} />
      {open && (
        <div class="menu">
          {saved && (
            <button type="button" onClick={reconnect}>
              {t.reconnect(saved.name)}
            </button>
          )}
          <button type="button" onClick={pick}>
            {folder ? t.otherFolder : t.pickFolder}
          </button>
          {folder && (
            <button type="button" onClick={remove}>
              {t.removeFolder}
            </button>
          )}
          <p class="muted">{t.folderLimits}</p>
        </div>
      )}
    </div>
  );
}
