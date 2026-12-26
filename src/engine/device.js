import { MODEL_ID, MODEL_ID_F32 } from '../config.js';

const NEEDED_BYTES = 1.3e9;

/** @param {{ua: string, touch: number, width: number, height: number}} d */
export function deviceKind({ ua, touch, width, height }) {
  const small = Math.min(width, height) < 600;
  if (/iPhone|iPod/.test(ua) || (/Android/.test(ua) && (/Mobile/.test(ua) || small))) return 'phone';
  if (/Android/.test(ua)) return 'android-tablet';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'ipad';
  if (/Linux|X11/.test(ua) && !/CrOS/.test(ua)) return 'linux';
  return 'computer';
}

async function freeBytes() {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return quota - usage;
  } catch {
    return null;
  }
}

/**
 * Prüft das Gerät, bevor etwas heruntergeladen wird.
 * @returns {Promise<{kind: string, can: boolean, reason?: string, modelId?: string, cached?: boolean, space?: boolean | null}>}
 */
export async function checkDevice() {
  const kind = deviceKind({ ua: navigator.userAgent, touch: navigator.maxTouchPoints, width: screen.width, height: screen.height });
  if (kind === 'phone' || kind === 'android-tablet') return { kind, can: false, reason: kind };
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null);
  if (!adapter) return { kind, can: false, reason: kind === 'linux' ? 'linux' : 'no-gpu' };
  const modelId = adapter.features.has('shader-f16') ? MODEL_ID : MODEL_ID_F32;
  const cached = await isCached(modelId);
  const free = await freeBytes();
  return { kind, can: true, modelId, cached, space: cached || free === null ? true : free > NEEDED_BYTES };
}

const LOADED = 'model-loaded';
export const rememberLoaded = (modelId) => localStorage.setItem(LOADED, modelId);

async function isCached(modelId) {
  try {
    if (localStorage.getItem(LOADED) !== modelId) return false;
    // Der Browser darf den Speicher jederzeit leeren, darum zusätzlich nachsehen.
    const cache = await caches.open('webllm/model');
    return (await cache.keys()).some((r) => r.url.includes(modelId));
  } catch {
    return false;
  }
}
