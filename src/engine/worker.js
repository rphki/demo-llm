// Das Modell rechnet in einem eigenen Thread, damit die Oberfläche flüssig bleibt.
import { MLCEngine } from '@mlc-ai/web-llm';
import { countParts } from './tokens.js';

// When the browser takes the graphics chip away, WebLLM unloads the model without telling anyone.
// So the worker watches every device itself and reports the loss.
let reportLoss;
const loss = new Promise((resolve) => (reportLoss = resolve));
const adapter = globalThis.GPUAdapter?.prototype;
if (adapter) {
  const { requestDevice } = adapter;
  adapter.requestDevice = async function (...args) {
    const device = await requestDevice.apply(this, args);
    device.lost.then(({ reason, message }) => {
      postMessage({ type: 'lost', reason, message });
      reportLoss();
    });
    return device;
  };
}

const engine = new MLCEngine({
  initProgressCallback: (p) => postMessage({ type: 'progress', progress: p.progress, text: p.text }),
});
let modelId = null;

// WebLLM gibt seinen Tokenizer nicht offiziell heraus. Die Version ist in package.json festgelegt.
const tokenizer = () => engine.loadedModelIdToPipeline.get(modelId).tokenizer;

const tasks = {
  async load({ id }) {
    await engine.reload(id);
    modelId = id;
    // A short trial run: if the graphics chip cannot cope, this shows now and not at the first question.
    await engine.completions.create({ prompt: 'Hello', max_tokens: 2 });
    return true;
  },
  count: ({ texts }) =>
    countParts(
      texts.map((text) => ({ text })),
      (t) => tokenizer().encode(t).length,
    ),
  async generate({ prompt, params, call }) {
    // Rohtext statt Nachrichtenliste: So bekommt das Modell genau das, was die Anzeige zeigt.
    const stream = await engine.completions.create({ ...params, prompt, stream: true, stream_options: { include_usage: true } });
    let text = '';
    let usage = null;
    let finish = null;
    for await (const piece of stream) {
      text += piece.choices[0]?.text ?? '';
      finish = piece.choices[0]?.finish_reason ?? finish;
      if (piece.usage) usage = piece.usage;
      postMessage({ type: 'partial', call, text });
    }
    return { text: text.trim(), tokensIn: usage?.prompt_tokens, tokensOut: usage?.completion_tokens, finish };
  },
};

onmessage = async ({ data }) => {
  if (data.task === 'stop') return engine.interruptGenerate();
  try {
    postMessage({ type: 'done', call: data.call, result: await tasks[data.task](data) });
  } catch (e) {
    // A failed calculation can arrive just before the loss that caused it. The page has to hear about the loss first.
    await Promise.race([loss, new Promise((resolve) => setTimeout(resolve, 300))]);
    postMessage({ type: 'failed', call: data.call, name: e?.name, message: String(e?.message ?? e) });
  }
};
