import { useEffect, useState } from 'preact/hooks';
import { hasSpace } from '../engine/device.js';
import { DEFAULT_MODEL, downloadedModels } from '../engine/models.js';
import { num, t } from '../i18n/index.js';
import { Brand, Logo, Spinner } from './bits.jsx';

export function Start({ mobile, device, model, loading, error, onLoad, onModels, onHood }) {
  const [cached, setCached] = useState(false);
  const server = model.source === 'server';
  useEffect(() => {
    if (device?.can && !server) downloadedModels(device.f16).then((list) => setCached(list.includes(model)));
  }, [device, model, loading]);
  const [title, text] = t.start[mobile ? 'mobile' : (device?.reason ?? 'ready')];
  const size = num(model.download ?? 0);

  return (
    <div class="start">
      <main>
        <div class="start-brand">
          <Logo size={64} />
          <Brand />
        </div>
        <h1>{title}</h1>
        <p>{text}</p>
        {!mobile && !device && (
          <p class="waiting muted">
            <Spinner /> {t.checking}
          </p>
        )}
        {device?.can && !server && (
          <ul class="checks">
            <li>
              <strong>{t.browser}</strong> {t.suitable}
            </li>
            <li>
              <strong>{t.gpu}</strong> {t.suitable}
            </li>
            <li>
              <strong>{t.space}</strong> {cached ? t.spaceCached : hasSpace(device, model) ? t.spaceOk : t.spaceLow(size)}
            </li>
          </ul>
        )}
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
        {loading ? (
          <div class="loading">
            <progress value={loading.progress} max="1" aria-label={t.progressLabel} />
            <p class="muted">{t.loading(loading.cached, Math.round(loading.progress * 100))}</p>
          </div>
        ) : (
          device && (
            <div class="start-actions">
              {(device.can || server) && (
                <button type="button" class="button primary big" onClick={() => onLoad(model)}>
                  {server || cached ? t.startModel(model.name) : t.loadModel(model.name, size)}
                </button>
              )}
              <button type="button" class={device.can || server ? 'link' : 'button primary big'} onClick={onModels}>
                {device.can || server ? t.otherModel : t.useOwnServer}
              </button>
            </div>
          )
        )}
        {device?.can && model === DEFAULT_MODEL && !cached && (
          <p class="small">
            <strong>{t.why[0]}</strong> {t.why[1]}
          </p>
        )}
        {device?.can && !server && !cached && !loading && <p class="muted small">{t.downloadNote(model.name)}</p>}
        {!mobile && (
          <p class="small">
            <button type="button" class="link" onClick={onHood}>
              {t.hoodFirst}
            </button>
          </p>
        )}
      </main>
    </div>
  );
}
