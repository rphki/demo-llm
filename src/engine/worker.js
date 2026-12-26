// Das Modell rechnet in einem eigenen Thread, damit die Oberfläche flüssig bleibt.
import { MLCEngine } from '@mlc-ai/web-llm';
import { countParts } from './context.js';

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
    postMessage({ type: 'failed', call: data.call, name: e?.name, message: String(e?.message ?? e) });
  }
};
