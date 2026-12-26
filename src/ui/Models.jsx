import { useEffect, useRef, useState } from 'preact/hooks';
import { hasSpace } from '../engine/device.js';
import { DEFAULT_MODEL, MODELS, deleteModel, downloadedModels, webllmId } from '../engine/models.js';
import { DEFAULT_URL, cleanUrl, describe, listServer } from '../engine/server.js';
import { num, t } from '../i18n/index.js';
import { ICONS, Icon, Spinner } from './bits.jsx';

const OLLAMA_ORIGIN = location.origin;

/** Fenster zur Wahl des Modells: im Browser oder auf einem eigenen Server. */
export function Models({ device, active, loading, error, locked, onChoose, onCancel, onClose }) {
  const dialog = useRef();
  const [downloaded, setDownloaded] = useState([]);
  const refresh = () => device?.can && downloadedModels(device.f16).then(setDownloaded);
  useEffect(() => dialog.current.showModal(), []);
  useEffect(() => void refresh(), [device, loading]);

  const remove = async (model) => {
    await deleteModel(webllmId(model, device.f16));
    refresh();
  };
  const row = (model) => (
    <Row
      key={model.id}
      model={model}
      here={downloaded.includes(model)}
      active={active?.id === model.id && active.source === 'browser'}
      space={hasSpace(device, model)}
      locked={locked || !!loading}
      onChoose={() => onChoose(model)}
      onRemove={() => remove(model)}
    />
  );
  const more = MODELS.filter((m) => !downloaded.includes(m));

  return (
    <dialog
      ref={dialog}
      class="models"
      aria-label={t.models}
      onClose={onClose}
      onCancel={(e) => loading && e.preventDefault()}
      onClick={(e) => !loading && e.target === dialog.current && dialog.current.close()}
    >
      <div>
        <div class="line between">
          <h2>{t.models}</h2>
          <button type="button" class="link" disabled={!!loading} onClick={() => dialog.current.close()}>
            {t.close}
          </button>
        </div>
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
        {loading && (
          <div class="loading">
            <p>
              <strong>{loading.model.name}</strong>
            </p>
            <progress value={loading.progress} max="1" aria-label={t.progressLabel} />
            <div class="line between">
              <p class="muted">{t.loading(loading.cached, Math.round(loading.progress * 100))}</p>
              <button type="button" class="link" onClick={onCancel}>
                {t.cancel}
              </button>
            </div>
          </div>
        )}
        {locked && <p class="muted">{t.modelsLocked}</p>}
        <p class="why">
          <strong>{t.why[0]}</strong> {t.why[1]}
        </p>
        {device && !device.can && <p class="muted">{t.browserImpossible}</p>}
        {device?.can && downloaded.length > 0 && (
          <section>
            <h3>{t.downloaded}</h3>
            <ul>{downloaded.map(row)}</ul>
          </section>
        )}
        {device?.can && more.length > 0 && (
          <section>
            <h3>{t.moreModels}</h3>
            <ul>{more.map(row)}</ul>
          </section>
        )}
        <Server active={active} locked={locked || !!loading} onChoose={onChoose} />
      </div>
    </dialog>
  );
}

function Row({ model, here, active, space, locked, onChoose, onRemove }) {
  return (
    <li>
      <div class="grow">
        <p>
          <strong>{model.name}</strong>
          {model === DEFAULT_MODEL && <span class="badge">{t.recommended}</span>}
        </p>
        <p class="muted small">
          {t.modelNotes[model.note]} {t.modelSize(num(model.download), num(model.memory))}
          {model.thinks && ` ${t.canThink}`}
        </p>
        {!here && !space && <p class="small low">{t.spaceShort}</p>}
      </div>
      {here && !active && (
        <button type="button" class="link" disabled={locked} aria-label={`${t.remove}: ${model.name}`} onClick={onRemove}>
          {t.remove}
        </button>
      )}
      {active ? (
        <span class="active">{t.inUse}</span>
      ) : (
        <button type="button" class="button small-button" disabled={locked} aria-label={`${here ? t.use : t.download}: ${model.name}`} onClick={onChoose}>
          {here ? t.use : t.download}
        </button>
      )}
    </li>
  );
}

function Server({ active, locked, onChoose }) {
  const current = active?.source === 'server' ? active : null;
  const [url, setUrl] = useState(current?.url ?? DEFAULT_URL);
  const [models, setModels] = useState(null);
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const attempt = (action) => async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (problem) {
      setError(problem.message);
    }
    setBusy(false);
  };
  const connect = attempt(async () => {
    setModels(null);
    const clean = cleanUrl(url);
    setUrl(clean);
    const list = await listServer(clean);
    if (!list.length) throw new Error(t.serverEmpty);
    setModels(list);
    setId(list.find((m) => m.id === current?.id)?.id ?? list[0].id);
  });
  const use = attempt(async () => onChoose(await describe(models.find((m) => m.id === id))));

  return (
    <section>
      <h3>{t.ownServer}</h3>
      <p class="muted small">{t.ownServerInfo}</p>
      {current && (
        <p>
          <strong>{current.name}</strong> <span class="active">{t.inUse}</span>
        </p>
      )}
      <form class="line" onSubmit={connect}>
        <input
          type="text"
          inputMode="url"
          spellcheck={false}
          aria-label={t.serverUrl}
          value={url}
          onInput={(e) => {
            setUrl(e.currentTarget.value);
            setModels(null);
          }}
        />
        <button type="submit" class="button small-button" disabled={busy || locked || !url.trim()}>
          {busy && <Spinner />}
          {t.fetchModels}
        </button>
      </form>
      {error && (
        <p class="error" role="alert">
          {error}
        </p>
      )}
      {models && (
        <form class="line" onSubmit={use}>
          <span class="select">
            <select aria-label={t.serverModel} value={id} disabled={locked} onChange={(e) => setId(e.currentTarget.value)}>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <Icon d={ICONS.down} size={14} box={14} width={2} />
          </span>
          <button type="submit" class="button primary small-button" disabled={busy || locked}>
            {t.use}
          </button>
        </form>
      )}
      <details>
        <summary>{t.serverHelp}</summary>
        <p>{t.serverHelpBrowser}</p>
        <p>{t.serverHelpOllama}</p>
        <pre>
          {`# macOS\nlaunchctl setenv OLLAMA_ORIGINS "${OLLAMA_ORIGIN}"\n\n# Windows\nsetx OLLAMA_ORIGINS "${OLLAMA_ORIGIN}"\n\n# ${t.terminal}\nOLLAMA_ORIGINS="${OLLAMA_ORIGIN}" ollama serve`}
        </pre>
        <p>{t.serverHelpLlama}</p>
        <pre>llama-server -m {t.modelFile}.gguf --port 8080</pre>
      </details>
    </section>
  );
}
