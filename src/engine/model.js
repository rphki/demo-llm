import { t } from '../i18n/index.js';

/** Das Modell im Browser. In den Tests steht dafür tests/fixtures/model.js mit derselben Schnittstelle. */
export function createModel({ onProgress }) {
  const open = new Map();
  let worker;
  let next = 0;
  let closed = null;
  let disposed = false;
  let id = null;
  let ready = null;

  const failAll = (error) => {
    open.forEach((c) => c.reject(error));
    open.clear();
  };
  const close = (error) => {
    worker.terminate();
    closed = error;
    failAll(error);
  };
  function start() {
    const current = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker = current;
    closed = null;
    current.onmessage = ({ data }) => {
      if (current !== worker || closed) return;
      if (data.type === 'progress') return onProgress(data);
      if (data.type === 'lost') {
        console.error('GPU device lost:', data.reason, data.message);
        return close(Object.assign(new Error('GPU device lost'), { name: 'DeviceLostError' }));
      }
      const call = open.get(data.call);
      if (!call) return;
      if (data.type === 'partial') return call.onText?.(data.text);
      open.delete(data.call);
      if (data.type === 'done') call.resolve(data.result);
      else call.reject(Object.assign(new Error(data.message), { name: data.name }));
    };
    // Ohne Meldung heißt: Die Datei für den Worker ließ sich nicht laden.
    current.onerror = (e) => failAll(e.message ? new Error(e.message) : Object.assign(new Error(t.errorNetwork), { name: 'NetworkError' }));
  }
  const send = (task, data, onText) =>
    new Promise((resolve, reject) => {
      if (closed) return reject(closed);
      const call = next++;
      open.set(call, { resolve, reject, onText });
      worker.postMessage({ task, call, ...data });
    });
  const load = (modelId) => {
    id = modelId;
    ready = send('load', { id });
    return ready;
  };
  // Requests wait until the model is loaded, also after a restart.
  const whenReady = async (...request) => {
    await ready;
    return send(...request);
  };

  start();
  return {
    load,
    /** Loads the same model again in a new worker, from the browser cache. */
    async restart() {
      if (disposed) throw closed;
      close(new DOMException('Model restarted', 'AbortError'));
      start();
      return load(id);
    },
    count: (texts) => whenReady('count', { texts }),
    generate: ({ prompt, params }, onText) => whenReady('generate', { prompt, params }, onText),
    stop: () => worker.postMessage({ task: 'stop' }),
    /** Beendet das Modell und gibt den Grafikspeicher frei, auch mitten im Laden. */
    dispose() {
      disposed = true;
      close(new DOMException('Model closed', 'AbortError'));
    },
  };
}
