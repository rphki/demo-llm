import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_NAME, REPO_URL, VERSION } from '../config.js';
import { lang, t } from '../i18n/index.js';
import { Logo } from './bits.jsx';
import photo from './raphael-kirchner.webp';

export function About({ onClose }) {
  const dialog = useRef();
  const [message, setMessage] = useState('');
  useEffect(() => dialog.current.showModal(), []);
  const recommend = () => {
    const text = `${t.recommendText}\n${location.origin}${location.pathname}`;
    // Ohne Zugriff auf die Zwischenablage steht der Text zum Markieren da.
    navigator.clipboard.writeText(text).then(
      () => setMessage(t.recommendCopied),
      () => setMessage(text),
    );
  };
  return (
    <dialog ref={dialog} class="about" aria-label={t.aboutApp(APP_NAME)} onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
      <div>
        <div class="about-head">
          <div>
            <h2>{APP_NAME}</h2>
            <p class="muted">{t.version} {VERSION}</p>
          </div>
          <Logo size={92} />
        </div>
        <p lang="en">
          Copyright 2026 Raphael Kirchner
          <br />
          Code: Apache-2.0 • Content: CC BY-SA 4.0
          <br />
          Icon &amp; photo: all rights reserved
          <br />
          Powered by{' '}
          <a href="licenses.txt" target="_blank">
            open source software
          </a>
          , above all{' '}
          <a href="https://github.com/mlc-ai/web-llm" target="_blank" rel="noopener">
            WebLLM
          </a>
        </p>
        <p>
          {t.tagline[0]}
          <br />
          {t.tagline[1]}
        </p>
        <p>
          <a href={REPO_URL} target="_blank" rel="noopener">
            {REPO_URL.replace('https://', '')}
          </a>
        </p>
        <p>
          <a href={`https://rphki.com/${lang}/impressum.html`} target="_blank" rel="noopener">
            {t.imprint}
          </a>{' '}
          •{' '}
          <a href={`https://rphki.com/${lang}/privacy-demo-llm.html`} target="_blank" rel="noopener">
            {t.privacy}
          </a>
        </p>
        <p>
          <button type="button" onClick={recommend}>
            {t.recommend(APP_NAME)}
          </button>{' '}
          •{' '}
          <a href={`${REPO_URL}/issues`} target="_blank" rel="noopener">
            {t.report}
          </a>
        </p>
        <p class="about-message muted" role="status">
          {message}
        </p>
        <div class="about-foot">
          <div>
            <p>
              {t.workshops[0]}
              <br />
              {t.workshops[1]}{' '}
              <a href="https://rphki.com" target="_blank" rel="noopener">
                rphki.com
              </a>
            </p>
            <p>
              {t.consulting}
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
