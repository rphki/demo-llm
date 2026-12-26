import { useEffect, useRef } from 'preact/hooks';
import { APP_NAME, REPO_URL, VERSION } from '../config.js';
import { Logo } from './bits.jsx';
import photo from './raphael-kirchner.webp';

export function About({ onClose }) {
  const dialog = useRef();
  useEffect(() => dialog.current.showModal(), []);
  return (
    <dialog ref={dialog} class="about" aria-label={`Über ${APP_NAME}`} onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
      <div>
        <div class="about-head">
          <div>
            <h2>{APP_NAME}</h2>
            <p class="muted">Version {VERSION}</p>
          </div>
          <Logo size={92} />
        </div>
        <p lang="en">
          Copyright 2026 Raphael Kirchner
          <br />
          Licence: Apache-2.0 • Icon &amp; photo: all rights reserved
          <br />
          Powered by WebLLM and Qwen3
        </p>
        <p>
          Zeigt, was ein Sprachmodell wirklich bekommt
          <br />
          und wie daraus eine Antwort wird.
        </p>
        <p>
          <a href={REPO_URL} target="_blank" rel="noopener">
            Quellcode
          </a>
          {' · '}
          <a href="licenses.txt" target="_blank">
            Lizenzen der Bausteine
          </a>
        </p>
        <div class="about-foot">
          <div>
            <p>
              Mit KI-Agenten gebaut. Wie das geht, zeige ich
              <br />
              in meinen Workshops:{' '}
              <a href="https://rphki.com" target="_blank" rel="noopener">
                rphki.com
              </a>
            </p>
            <p>
              Beratung für Software- und KI-Projekte:
              <br />
              <a href="https://customwebcode.com" target="_blank" rel="noopener">
                customwebcode.com
              </a>
            </p>
          </div>
          <img src={photo} alt="Raphael Kirchner" width="84" height="84" />
        </div>
      </div>
    </dialog>
  );
}
