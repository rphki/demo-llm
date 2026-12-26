import { useEffect, useState } from 'preact/hooks';
import { MODEL_NAME } from '../config.js';
import { checkDevice } from '../engine/device.js';
import { Brand, Logo, Spinner } from './bits.jsx';

const INTRO = 'Du chattest links und liest rechts mit, was das Modell wirklich bekommt. Das Modell läuft auf deinem Computer. Deine Fragen verlassen ihn nur, wenn du die Wikipedia-Suche einschaltest. Dateien aus deinem Ordner bleiben immer bei dir.';
const TEXTS = {
  ready: ['Schau einem Sprachmodell beim Arbeiten zu', INTRO],
  ipad: ['Auf dem iPad ist es ein Versuch', 'Dein iPad bringt die nötige Technik mit. Ob der Arbeitsspeicher für das Modell reicht, zeigt sich erst beim Laden. Lädt sich die Seite dabei von selbst neu, war es zu groß.'],
  'android-tablet': ['Android-Tablets werden noch nicht unterstützt', 'Auf vielen dieser Geräte bricht das Modell beim Laden ab. Nimm bitte einen Computer mit Chrome, Edge, Safari oder Firefox.'],
  linux: ['Dein Browser gibt den Grafikchip nicht frei', 'Unter Linux ist die nötige Technik (WebGPU) oft noch abgeschaltet. Probier es mit dem aktuellen Chrome oder auf einem anderen Computer.'],
  'no-gpu': ['Dein Browser gibt den Grafikchip nicht frei', 'Das Modell braucht WebGPU. Das können aktuelle Versionen von Chrome und Edge, Safari ab macOS 26 und Firefox.'],
  phone: ['Bitte am Computer öffnen', 'Chat und Kontext stehen nebeneinander. Dafür ist ein Handy zu klein, und das Modell braucht mehr Speicher, als es hat.'],
};

export function Start({ loading, error, onLoad, onDemo, onHood }) {
  const [device, setDevice] = useState(null);
  useEffect(() => void checkDevice().then(setDevice), []);
  const [title, text] = TEXTS[device?.reason ?? (device?.kind === 'ipad' ? 'ipad' : 'ready')];

  return (
    <div class="start">
      <main>
        <div class="start-brand">
          <Logo size={64} />
          <Brand />
        </div>
        <h1>{title}</h1>
        <p>{text}</p>
        {!device && (
          <p class="waiting muted">
            <Spinner /> Dein Gerät wird geprüft …
          </p>
        )}
        {device?.can && (
          <ul class="checks">
            <li>
              <strong>Browser</strong> geeignet
            </li>
            <li>
              <strong>Grafikchip</strong> geeignet
            </li>
            {device.kind === 'ipad' && (
              <li>
                <strong>Arbeitsspeicher</strong> unklar
              </li>
            )}
            <li>
              <strong>Speicherplatz</strong> {device.cached ? 'Modell ist schon geladen' : device.space ? 'reicht aus' : 'wird knapp, das Modell braucht rund 1 GB'}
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
            <progress value={loading.progress} max="1" aria-label="Fortschritt beim Laden" />
            <p class="muted">
              {device?.cached ? 'Das Modell startet' : 'Das Modell wird geladen'}, {Math.round(loading.progress * 100)} %. Lass die Seite so lange offen.
            </p>
          </div>
        ) : (
          device && (
            <div class="start-actions">
              {device.can && (
                <button type="button" class="button primary big" onClick={() => onLoad(device)}>
                  {device.cached ? 'Modell starten' : 'Modell laden (rund 1 GB)'}
                </button>
              )}
              <button type="button" class={`button big ${device.can ? '' : 'primary'}`} onClick={onDemo}>
                Beispiel ohne Modell ansehen
              </button>
            </div>
          )
        )}
        {device?.can && !device.cached && !loading && <p class="muted small">Den Download gibt es nur beim ersten Mal, am besten im WLAN. {MODEL_NAME} kommt von Hugging Face und bleibt danach im Browser gespeichert.</p>}
        <p class="small">
          <button type="button" class="link" onClick={onHood}>
            Erst mal unter die Haube schauen
          </button>
        </p>
      </main>
    </div>
  );
}
