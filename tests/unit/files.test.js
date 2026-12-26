import { describe, expect, it, vi } from 'vitest';
import { readAll } from '../../src/engine/files.js';

const file = (name, size = 10) => ({ name, getFile: vi.fn(async () => ({ size, text: async () => name })) });
const list = (n, name, size) => Array.from({ length: n }, (_, i) => file(name(i), size));

describe('Ordner lesen', () => {
  it('überspringt andere Formate und große Dateien', async () => {
    const image = file('c.png');
    const result = await readAll([file('b.md'), file('a.txt'), image, file('d.csv', 2e6)]);
    expect(result).toMatchObject({ skipped: 2, partial: false });
    expect(result.files.map((f) => f.name)).toEqual(['a.txt', 'b.md']);
    expect(image.getFile).not.toHaveBeenCalled();
  });
  it('hört bei 200 Dateien auf', async () => {
    const files = list(300, (i) => `${i}.md`);
    const result = await readAll(files);
    expect(result.files).toHaveLength(200);
    expect(result.partial).toBe(true);
    expect(files[250].getFile).not.toHaveBeenCalled();
  });
  it('hört bei 10 MB auf', async () => {
    const result = await readAll(list(12, (i) => `${i}.md`, 1024 * 1024));
    expect(result.files).toHaveLength(10);
    expect(result.partial).toBe(true);
  });
  it('läuft nicht endlos durch riesige Ordner', async () => {
    let seen = 0;
    const endless = (function* () {
      while (true) yield file(`${seen++}.png`);
    })();
    expect((await readAll(endless)).partial).toBe(true);
    expect(seen).toBeLessThan(6000);
  });
});
