// Name, Version und Grenzen stehen nur hier, die Modelle in engine/models.js.
export const NAME = ['Demo', 'LLM'];
export const APP_NAME = NAME.join(' ');
export const VERSION = '0.1.0';
export const REPO_URL = 'https://github.com/rphki/demo-llm';

export const CONTEXT_SIZE = 4096;
// So oft darf das Modell bei der agentischen Suche höchstens suchen.
export const SEARCH_ROUNDS = 3;
// Mit Thinking braucht das Modell mehr Platz, denn das Nachdenken zählt zur Antwort.
export const MAX_ANSWER = 512;
export const MAX_THINKING_ANSWER = 1536;
// Werte, die Qwen3 für beide Fälle empfiehlt.
export const SEARCH_SAMPLING = { temperature: 0.2, top_p: 0.8 };
export const SAMPLING = { temperature: 0.7, top_p: 0.8 };
export const THINKING_SAMPLING = { temperature: 0.6, top_p: 0.95 };
