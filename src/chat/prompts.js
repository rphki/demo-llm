// Fertige System-Prompts je Sprache.
import { lang } from '../i18n/index.js';

export const PROMPTS = {
  de: [
    { id: 'help', name: 'Hilfreicher Assistent', text: 'Du bist ein hilfreicher Assistent. Antworte kurz und auf Deutsch.' },
    { id: 'own', name: 'Eigener', text: 'Du bist ' },
    { id: 'none', name: 'Ohne System-Prompt', text: '' },
  ],
  en: [
    { id: 'help', name: 'Helpful assistant', text: 'You are a helpful assistant. Keep your answers short.' },
    { id: 'own', name: 'Your own', text: 'You are ' },
    { id: 'none', name: 'No system prompt', text: '' },
  ],
};

export const prompts = () => PROMPTS[lang];
