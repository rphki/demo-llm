// Eigener Ordner und angehängtes Dokument. Beides wird nur gelesen und bleibt auf dem Gerät.
export const TEXT_TYPES = ['.md', '.markdown', '.txt', '.json', '.csv'];
const MAX_FILES = 200;
const MAX_BYTES = 1024 * 1024;

export const canLinkFolder = () => 'showDirectoryPicker' in window;
const isText = (name) => TEXT_TYPES.some((t) => name.toLowerCase().endsWith(t));

/** Liest Textdateien und zählt, was übersprungen wurde. */
async function readAll(entries) {
  const files = [];
  let skipped = 0;
  for await (const { name, getFile } of entries) {
    if (!isText(name) || files.length >= MAX_FILES) {
      skipped++;
      continue;
    }
    const file = await getFile();
    if (file.size > MAX_BYTES) skipped++;
    else files.push({ name, text: await file.text() });
  }
  files.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return { files, skipped };
}

async function* walk(dir, path = '') {
  for await (const [name, entry] of dir.entries()) {
    if (name.startsWith('.') || name === 'node_modules') continue;
    if (entry.kind === 'directory') yield* walk(entry, `${path}${name}/`);
    else yield { name: path + name, getFile: () => entry.getFile() };
  }
}

export async function readLinkedFolder(handle) {
  return { name: handle.name, handle, ...(await readAll(walk(handle))) };
}

/** Chrome und Edge: Ordner verknüpfen. @returns null, wenn abgebrochen wurde */
export async function linkFolder() {
  try {
    const handle = await window.showDirectoryPicker({ mode: 'read' });
    await saveHandle(handle);
    return await readLinkedFolder(handle);
  } catch (e) {
    if (e.name === 'AbortError') return null;
    throw e;
  }
}

/** Safari und Firefox: einmalige Auswahl über ein Dateifeld. */
export async function readPickedFolder(fileList) {
  const list = [...fileList].filter((f) => !f.webkitRelativePath.split('/').some((p) => p.startsWith('.') || p === 'node_modules'));
  if (!list.length) return null;
  const [root] = list[0].webkitRelativePath.split('/');
  const entries = list.map((f) => ({ name: f.webkitRelativePath.split('/').slice(1).join('/') || f.name, getFile: async () => f }));
  return { name: root || 'Dateien', ...(await readAll(entries)) };
}

export async function readDocument(file) {
  if (!isText(file.name)) throw new Error(`Das geht nur mit Text: ${TEXT_TYPES.join(', ')}`);
  if (file.size > MAX_BYTES) throw new Error('Das Dokument ist zu groß, höchstens 1 MB.');
  const text = (await file.text()).trim();
  if (!text) throw new Error('Das Dokument ist leer.');
  return { name: file.name, text };
}

// Der Browser merkt sich die Verknüpfung, erlauben muss man sie bei Bedarf neu.
const store = (mode, run) =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open('demo-llm', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('folder');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('folder', mode);
      const req = run(tx.objectStore('folder'));
      tx.oncomplete = () => {
        open.result.close();
        resolve(req.result);
      };
      tx.onerror = () => reject(tx.error);
    };
  });
const saveHandle = (handle) => store('readwrite', (s) => s.put(handle, 'handle')).catch(() => {});
export const forgetFolder = () => store('readwrite', (s) => s.delete('handle')).catch(() => {});

/** @returns {Promise<{handle: object, allowed: boolean} | null>} */
export async function savedFolder() {
  if (!canLinkFolder()) return null;
  const handle = await store('readonly', (s) => s.get('handle')).catch(() => null);
  return handle ? { handle, allowed: (await handle.queryPermission({ mode: 'read' })) === 'granted' } : null;
}
export const allowFolder = async (handle) => (await handle.requestPermission({ mode: 'read' })) === 'granted';
