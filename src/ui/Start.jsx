import { useEffect, useState } from 'preact/hooks';
import { MODEL_NAME } from '../config.js';
import { checkDevice } from '../engine/device.js';
import { t } from '../i18n/index.js';
import { Brand, Logo, Spinner } from './bits.jsx';

export function Start({ mobile, loading, error, onLoad, onHood }) {
  const [device, setDevice] = useState(null);
  useEffect(() => void (mobile || checkDevice().then(setDevice)), []);
  const [title, text] = t.start[mobile ? 'mobile' : (device?.reason ?? 'ready')];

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
        {device?.can && (
          <ul class="checks">
            <li>
              <strong>{t.browser}</strong> {t.suitable}
            </li>
            <li>
              <strong>{t.gpu}</strong> {t.suitable}
            </li>
            <li>
              <strong>{t.space}</strong> {device.cached ? t.spaceCached : device.space ? t.spaceOk : t.spaceLow}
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
            <p class="muted">
              {t.loading(device?.cached, Math.round(loading.progress * 100))}
            </p>
          </div>
        ) : (
          device?.can && (
            <div class="start-actions">
              <button type="button" class="button primary big" onClick={() => onLoad(device)}>
                {device.cached ? t.startModel : t.loadModel}
              </button>
            </div>
          )
        )}
        {device?.can && !device.cached && !loading && <p class="muted small">{t.downloadNote(MODEL_NAME)}</p>}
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
