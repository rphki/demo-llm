// Link auf eine Quelle, immer in einem neuen Tab: Wikipedia im Netz, eigene Dateien als reiner Text.
import { t } from '../i18n/index.js';

function openText(text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const SourceLink = ({ source, children }) =>
  source.href ? (
    <a href={source.href} title={t.openSource} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <button type="button" class="source" title={t.openSource} onClick={() => openText(source.document)}>
      {children}
    </button>
  );
