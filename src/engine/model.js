import { MAX_ANSWER, SAMPLING } from '../config.js';
import { t } from '../i18n/index.js';

/** Das Modell. In den Tests steht dafür tests/fixtures/model.js mit derselben Schnittstelle. */
export function createModel({ onProgress }) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const open = new Map();
  let next = 0;

  worker.onmessage = ({ data }) => {
    if (data.type === 'progress') return onProgress(data);
    const call = open.get(data.call);
    if (!call) return;
    if (data.type === 'partial') return call.onText?.(data.text);
    open.delete(data.call);
    if (data.type === 'done') call.resolve(data.result);
    else call.reject(Object.assign(new Error(data.message), { name: data.name }));
  };
  worker.onerror = (e) => {
    // Ohne Meldung heißt: Die Datei für den Worker ließ sich nicht laden.
    const error = e.message ? new Error(e.message) : Object.assign(new Error(t.errorNetwork), { name: 'NetworkError' });
    open.forEach((c) => c.reject(error));
    open.clear();
  };
  const send = (task, data, onText) =>
    new Promise((resolve, reject) => {
      const call = next++;
      open.set(call, { resolve, reject, onText });
      worker.postMessage({ task, call, ...data });
    });

  return {
    load: (id) => send('load', { id }),
    count: (texts) => send('count', { texts }),
    generate: ({ prompt }, onText) => send('generate', { prompt, params: { ...SAMPLING, max_tokens: MAX_ANSWER } }, onText),
    stop: () => worker.postMessage({ task: 'stop' }),
    dispose: () => worker.terminate(),
  };
}
