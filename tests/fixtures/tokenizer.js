import { fromPreTrained } from '@lenml/tokenizer-qwen3';
const tokenizer = fromPreTrained();
export const encode = (text) => tokenizer.encode(text, { add_special_tokens: false });
