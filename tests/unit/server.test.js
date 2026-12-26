import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanUrl, createServerModel, describe as describeModel, listServer, serverRequest } from '../../src/engine/server.js';

afterEach(() => vi.unstubAllGlobals());
const url = 'http://localhost:11434';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });
const stream = (...events) => {
  const text = events.map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('');
  // In krummen Stücken, so wie es aus dem Netz kommt.
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7));
        c.close();
      },
    }),
  );
};
const delta = (d, finish_reason = null) => ({ choices: [{ delta: d, finish_reason }] });

describe('Eigener Server', () => {
  it('räumt die Adresse auf', () => {
    expect(cleanUrl(' localhost:11434/v1/ ')).toBe(url);
    expect(cleanUrl('https://example.org/llm/')).toBe('https://example.org/llm');
    expect(() => cleanUrl('ftp://example.org')).toThrow();
    expect(() => cleanUrl('http://')).toThrow();
  });
  it('listet Modelle und fragt Ollama nach Thinking', async () => {
    vi.stubGlobal('fetch', async (address) =>
      address.endsWith('/v1/models')
        ? json({ data: [{ id: 'qwen3:4b' }] })
        : address.endsWith('/api/version')
          ? json({})
          : json({ capabilities: ['completion', 'thinking'] }),
    );
    const [model] = await listServer(url);
    expect(model).toMatchObject({ name: 'qwen3:4b', source: 'server', ollama: true, thinks: false });
    expect(await describeModel(model)).toMatchObject({ thinks: true });
  });
  it('steuert Thinking je nach Server', () => {
    const ask = (model, on) => serverRequest({ id: 'm', ...model }, [], on);
    expect(ask({ ollama: true, thinks: true }, false).reasoning_effort).toBe('none');
    expect(ask({ ollama: false, thinks: true }, true).chat_template_kwargs).toEqual({ enable_thinking: true });
    expect(ask({ ollama: true, thinks: false }, false)).not.toHaveProperty('reasoning_effort');
  });
  it('liest die Antwort mit und trennt das Nachdenken ab', async () => {
    vi.stubGlobal('fetch', async () =>
      stream(
        delta({ reasoning: 'Hm, überlegen.' }),
        delta({ content: 'Vier' }),
        delta({ content: '.' }, 'stop'),
        { choices: [], usage: { prompt_tokens: 9, completion_tokens: 5 } },
        '[DONE]',
      ),
    );
    const seen = [];
    const result = await createServerModel({ url }).generate({ request: {} }, (text) => seen.push(text));
    expect(result).toEqual({ text: '<think>\nHm, überlegen.\n</think>\n\nVier.', tokensIn: 9, tokensOut: 5, finish: 'stop' });
    expect(seen[0]).toBe('<think>\nHm, überlegen.');
  });
  it('zeigt Fehler verständlich', async () => {
    vi.stubGlobal('fetch', async () => json({ error: { message: 'model not found' } }, 404));
    await expect(createServerModel({ url }).generate({ request: {} }, () => {})).rejects.toThrow('model not found');
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(listServer(url)).rejects.toThrow('nicht erreichbar');
  });
});
