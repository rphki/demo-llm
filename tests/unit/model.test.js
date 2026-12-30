import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createModel } from '../../src/engine/model.js';
import { MODELS, isLost, smallerModel } from '../../src/engine/models.js';

let workers;
class FakeWorker {
  sent = [];
  terminate = vi.fn();
  constructor() {
    workers.push(this);
  }
  postMessage(data) {
    this.sent.push(data);
  }
  say(data) {
    this.onmessage({ data });
  }
  /** Answers the latest request. */
  done(result) {
    this.say({ type: 'done', call: this.sent.at(-1).call, result });
  }
}
beforeEach(() => {
  workers = [];
  vi.stubGlobal('Worker', FakeWorker);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const create = () => createModel({ onProgress: () => {} });
const tick = () => new Promise((r) => setTimeout(r));

describe('createModel', () => {
  it('rejects everything after a loss until it is restarted', async () => {
    const model = create();
    const loading = model.load('m');
    workers[0].done(true);
    await loading;
    const answer = model.generate({ prompt: 'x', params: {} }).catch((e) => e);
    await tick();
    workers[0].say({ type: 'lost', reason: 'unknown', message: '' });
    expect(isLost(await answer)).toBe(true);
    expect(isLost(await model.count(['x']).catch((e) => e))).toBe(true);
    expect(workers[0].terminate).toHaveBeenCalled();

    const restarting = model.restart();
    const count = model.count(['x']);
    await tick();
    expect(workers[1].sent).toEqual([{ task: 'load', call: expect.any(Number), id: 'm' }]);
    workers[1].done(true);
    await restarting;
    await tick();
    workers[1].done([1]);
    expect(await count).toEqual([1]);
  });
  it('reports a loss while loading', async () => {
    const model = create();
    const loading = model.load('m').catch((e) => e);
    workers[0].say({ type: 'lost', reason: 'destroyed', message: '' });
    expect(isLost(await loading)).toBe(true);
  });
  it('does not come back after it was disposed', async () => {
    const model = create();
    const loading = model.load('m').catch((e) => e);
    model.dispose();
    expect((await loading).name).toBe('AbortError');
    await expect(model.restart()).rejects.toMatchObject({ name: 'AbortError' });
    expect(workers).toHaveLength(1);
  });
});

describe('smallerModel', () => {
  it('needs at most half the graphics memory', () => {
    expect(smallerModel(MODELS.find((m) => m.id === 'Qwen3-8B')).name).toBe('Llama 3.2 3B');
    expect(smallerModel(MODELS.find((m) => m.id === 'SmolLM2-360M-Instruct'))).toBeUndefined();
  });
});
