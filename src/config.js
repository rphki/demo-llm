// Name, Version und Modell stehen nur hier.
export const NAME = ['Demo', 'LLM'];
export const APP_NAME = NAME.join(' ');
export const VERSION = '0.1.0';
export const REPO_URL = 'https://github.com/rphki/demo-llm';

export const MODEL_NAME = 'Qwen3 1.7B';
export const MODEL_ID = 'Qwen3-1.7B-q4f16_1-MLC';
// Für Grafikchips ohne 16-Bit-Gleitkomma (shader-f16).
export const MODEL_ID_F32 = 'Qwen3-1.7B-q4f32_1-MLC';

export const CONTEXT_SIZE = 4096;
export const MAX_ANSWER = 512;
export const SAMPLING = { temperature: 0.7, top_p: 0.8 };
