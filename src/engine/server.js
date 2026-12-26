// Ein eigener Server statt des Modells im Browser: Ollama, llama.cpp und andere mit der Schnittstelle von OpenAI.
import { t } from '../i18n/index.js';
import { estimateTokens } from './context.js';
import { countParts } from './tokens.js';

export const DEFAULT_URL = 'http://localhost:11434';

/** @returns {string} Adresse ohne /v1 und Schrägstrich am Ende */
export function cleanUrl(text) {
  const typed = text.trim();
  let url;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(typed) ? typed : `http://${typed}`);
  } catch {
    throw new Error(t.serverUrlBad);
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error(t.serverUrlBad);
  return (url.origin + url.pathname).replace(/\/+$/, '').replace(/\/v1$/, '');
}

const isPrivate = (host) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/.test(host);

/** Rechner im eigenen Netz erlaubt Chrome von einer https-Seite aus nur mit dieser Angabe. */
const access = (url) => (isPrivate(new URL(url).hostname) ? { targetAddressSpace: 'local' } : {});

async function request(url, options = {}) {
  let res;
  try {
    res = await fetch(url, { ...access(url), ...options });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(t.serverDown);
  }
  if (res.ok) return res;
  const { error } = await res.json().catch(() => ({}));
  throw new Error(t.serverError(error?.message ?? error ?? res.status));
}

const post = (url, body, signal) => request(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });

/** Fragt den Server nach seinen Modellen. */
export async function listServer(url) {
  const { data } = await (await request(`${url}/v1/models`)).json();
  // Nur Ollama verrät, welche Modelle nachdenken können.
  const ollama = await fetch(`${url}/api/version`, access(url)).then(
    (r) => r.ok,
    () => false,
  );
  return (data ?? []).map(({ id }) => ({ id, name: id, source: 'server', format: 'messages', url, ollama, thinks: !ollama }));
}

/** Ergänzt, ob ein Modell von Ollama nachdenken kann. */
export async function describe(model) {
  if (!model.ollama) return model;
  const info = await post(`${model.url}/api/show`, { model: model.id })
    .then((r) => r.json())
    .catch(() => ({}));
  return { ...model, thinks: !!info.capabilities?.includes('thinking') };
}

/** Der Teil der Anfrage, der das Nachdenken steuert. Dafür gibt es noch keinen gemeinsamen Standard. */
function thinkingOptions({ ollama, thinks }, thinking) {
  if (!thinks) return {};
  return ollama ? { reasoning_effort: thinking ? 'medium' : 'none' } : { chat_template_kwargs: { enable_thinking: thinking } };
}

export const serverRequest = (model, messages, thinking) => ({
  model: model.id,
  messages,
  max_tokens: thinking ? 3072 : 1024,
  stream: true,
  stream_options: { include_usage: true },
  ...thinkingOptions(model, thinking),
});

/** Liest die Antwort Zeile für Zeile. */
async function* events(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    const lines = (rest + (value ?? '')).split('\n');
    rest = done ? '' : lines.pop();
    for (const line of lines) {
      const data = line.match(/^data:\s*(.+)/)?.[1].trim();
      if (data && data !== '[DONE]') yield JSON.parse(data);
    }
    if (done) return;
  }
}

/** Dieselbe Schnittstelle wie das Modell im Browser, siehe model.js. */
export function createServerModel(model) {
  let abort = null;
  return {
    load: async () => true,
    // Den Tokenizer hat nur der Server, darum geschätzt.
    count: async (texts) =>
      countParts(
        texts.map((text) => ({ text })),
        estimateTokens,
      ),
    async generate({ request: body }, onText) {
      abort = new AbortController();
      let thinking = '';
      let answer = '';
      let usage = null;
      let finish = null;
      // Manche Server liefern das Nachdenken getrennt, hier kommt beides wieder in einen Text.
      const text = () => (thinking ? `<think>\n${thinking}${answer ? `\n</think>\n\n${answer}` : ''}` : answer);
      try {
        const res = await post(`${model.url}/v1/chat/completions`, body, abort.signal);
        for await (const event of events(res.body)) {
          if (event.error) throw new Error(t.serverError(event.error.message ?? event.error));
          const { delta, finish_reason: reason } = event.choices?.[0] ?? {};
          thinking += delta?.reasoning_content ?? delta?.reasoning ?? '';
          answer += delta?.content ?? '';
          finish = reason ?? finish;
          usage = event.usage ?? usage;
          onText(text());
        }
      } catch (e) {
        if (e.name !== 'AbortError') throw e;
        finish = 'abort';
      }
      return { text: text(), tokensIn: usage?.prompt_tokens, tokensOut: usage?.completion_tokens, finish };
    },
    stop: () => abort?.abort(),
    dispose: () => abort?.abort(),
  };
}
