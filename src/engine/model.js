import { t } from '../i18n/index.js';

/** Das Modell im Browser. In den Tests steht dafür tests/fixtures/model.js mit derselben Schnittstelle. */
export function createModel({ onProgress }) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const open = new Map();
  let next = 0;
  let closed = null;

  const failAll = (error) => {
    open.forEach((c) => c.reject(error));
    open.clear();
  };
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress') return onProgress(data);
    const call = open.get(data.call);
    if (!call) return;
    if (data.type === 'partial') return call.onText?.(data.text);
    open.delete(data.call);
    if (data.type === 'done') call.resolve(data.result);
    else call.reject(Object.assign(new Error(data.message), { name: data.name }));
  };
  // Ohne Meldung heißt: Die Datei für den Worker ließ sich nicht laden.
  worker.onerror = (e) => failAll(e.message ? new Error(e.message) : Object.assign(new Error(t.errorNetwork), { name: 'NetworkError' }));
  const send = (task, data, onText) =>
    new Promise((resolve, reject) => {
      if (closed) return reject(closed);
      const call = next++;
      open.set(call, { resolve, reject, onText });
      worker.postMessage({ task, call, ...data });
    });

  return {
    load: (id) => send('load', { id }),
    count: (texts) => send('count', { texts }),
    generate: ({ prompt, params }, onText) => send('generate', { prompt, params }, onText),
    stop: () => worker.postMessage({ task: 'stop' }),
    /** Beendet das Modell und gibt den Grafikspeicher frei, auch mitten im Laden. */
    dispose() {
      worker.terminate();
      closed = new DOMException('Model closed', 'AbortError');
      failAll(closed);
    },
  };
}
