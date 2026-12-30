// Die Modelle für den Browser. Alle gibt es fertig umgerechnet für WebLLM.
/**
 * download und memory in GB, memory ist der Grafikspeicher beim Rechnen.
 * thinks: Das Modell kann vor der Antwort nachdenken, und das lässt sich abschalten.
 */
export const MODELS = [
  { id: 'Qwen3-1.7B', name: 'Qwen3 1.7B', download: 1, memory: 2, format: 'chatml', thinks: true, note: 'default' },
  { id: 'SmolLM2-360M-Instruct', name: 'SmolLM2 360M', download: 0.2, memory: 0.4, format: 'chatml', thinks: false, note: 'tiny' },
  { id: 'Qwen3-0.6B', name: 'Qwen3 0.6B', download: 0.4, memory: 1.4, format: 'chatml', thinks: true, note: 'smaller' },
  { id: 'Llama-3.2-1B-Instruct', name: 'Llama 3.2 1B', download: 0.7, memory: 0.9, format: 'llama3', thinks: false, note: 'similar' },
  { id: 'Llama-3.2-3B-Instruct', name: 'Llama 3.2 3B', download: 1.8, memory: 2.3, format: 'llama3', thinks: false, note: 'better' },
  { id: 'Qwen3-4B', name: 'Qwen3 4B', download: 2.3, memory: 3.4, format: 'chatml', thinks: true, note: 'better' },
  { id: 'Qwen3-8B', name: 'Qwen3 8B', download: 4.6, memory: 5.7, format: 'chatml', thinks: true, note: 'best' },
].map((m) => ({ ...m, source: 'browser' }));

export const DEFAULT_MODEL = MODELS[0];

/** The browser took the graphics chip away. The model is gone and has to be loaded again. */
export const isLost = (error) => error?.name === 'DeviceLostError';

/** The largest model that needs at most half the graphics memory, if there is one. */
export const smallerModel = ({ memory }) => MODELS.filter((m) => m.memory <= memory / 2).sort((a, b) => b.memory - a.memory)[0];

/** Name bei WebLLM. Grafikchips ohne 16-Bit-Gleitkomma (shader-f16) brauchen eine eigene Fassung. */
export const webllmId = (model, f16) => `${model.id}-q4f${f16 ? 16 : 32}_1-MLC`;

const LOADED = 'model-loaded';
const CHOICE = 'model-choice';

const loadedIds = () => (localStorage.getItem(LOADED) ?? '').split(',').filter(Boolean);
export const rememberLoaded = (id) => localStorage.setItem(LOADED, [...new Set([...loadedIds(), id])].join(','));

/** Vollständig geladene Modelle. Der Browser darf den Speicher jederzeit leeren, darum zusätzlich nachsehen. */
export async function downloadedModels(f16) {
  try {
    const ids = loadedIds();
    const urls = (await (await caches.open('webllm/model')).keys()).map((r) => r.url);
    return MODELS.filter((m) => {
      const id = webllmId(m, f16);
      return ids.includes(id) && urls.some((u) => u.includes(`/${id}/`));
    });
  } catch {
    return [];
  }
}

export async function deleteModel(id) {
  localStorage.setItem(
    LOADED,
    loadedIds()
      .filter((i) => i !== id)
      .join(','),
  );
  for (const name of ['webllm/model', 'webllm/config']) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) if (request.url.includes(`/${id}/`)) await cache.delete(request);
  }
}

/** Zuletzt benutztes Modell, damit es beim nächsten Besuch gleich vorgeschlagen wird. */
export const saveChoice = (model) => localStorage.setItem(CHOICE, JSON.stringify(model.source === 'server' ? model : { id: model.id }));
export function savedChoice() {
  try {
    const saved = JSON.parse(localStorage.getItem(CHOICE));
    return saved?.source === 'server' ? saved : (MODELS.find((m) => m.id === saved?.id) ?? DEFAULT_MODEL);
  } catch {
    return DEFAULT_MODEL;
  }
}
