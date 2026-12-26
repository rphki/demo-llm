import { MODEL_ID, MODEL_ID_F32 } from '../config.js';

const NEEDED_BYTES = 1.3e9;

/** Nur Desktop-Rechner. iPads geben sich als Mac aus, haben aber einen Bildschirm für mehrere Finger. */
export const isMobile = ({ userAgent: ua, maxTouchPoints }) => /iPhone|iPad|iPod|Android|Mobile/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);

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
 * @returns {Promise<{can: boolean, reason?: string, modelId?: string, cached?: boolean, space?: boolean | null}>}
 */
export async function checkDevice() {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null);
  if (!adapter) return { can: false, reason: /Linux/.test(navigator.userAgent) ? 'linux' : 'no-gpu' };
  const modelId = adapter.features.has('shader-f16') ? MODEL_ID : MODEL_ID_F32;
  const cached = await isCached(modelId);
  const free = await freeBytes();
  return { can: true, modelId, cached, space: cached || free === null ? true : free > NEEDED_BYTES };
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
