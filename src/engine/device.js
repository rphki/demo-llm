/** Nur Desktop-Rechner. iPads geben sich als Mac aus, haben aber einen Bildschirm für mehrere Finger. */
export const isMobile = ({ userAgent: ua, maxTouchPoints }) => /iPhone|iPad|iPod|Android|Mobile/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);

/** Freier Speicher in GB oder null, wenn der Browser ihn nicht verrät. */
async function freeSpace() {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return (quota - usage) / 1e9;
  } catch {
    return null;
  }
}

/**
 * Prüft das Gerät, bevor etwas heruntergeladen wird.
 * @returns {Promise<{can: boolean, reason?: string, f16?: boolean, free?: number | null}>}
 */
export async function checkDevice() {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null);
  if (!adapter) return { can: false, reason: /Linux/.test(navigator.userAgent) ? 'linux' : 'no-gpu' };
  return { can: true, f16: adapter.features.has('shader-f16'), free: await freeSpace() };
}

/** Etwas Luft, weil der Browser beim Laden mehr braucht als die Dateien selbst. */
export const hasSpace = (device, model) => device.free === null || device.free > model.download * 1.3;
