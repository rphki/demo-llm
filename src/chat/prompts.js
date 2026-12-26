// Fertige System-Prompts je Sprache.
import { lang } from '../i18n/index.js';

export const PROMPTS = {
  de: [
    { id: 'help', name: 'Hilfreicher Assistent', text: 'Du bist ein hilfreicher Assistent. Antworte kurz und auf Deutsch.' },
    { id: 'pirate', name: 'Pirat', text: 'Du bist ein alter Pirat. Antworte kurz, auf Deutsch und immer in Piratensprache.' },
    { id: 'own', name: 'Eigener', text: 'Du bist ' },
    { id: 'none', name: 'Ohne System-Prompt', text: '' },
  ],
  en: [
    { id: 'help', name: 'Helpful assistant', text: 'You are a helpful assistant. Keep your answers short.' },
    { id: 'pirate', name: 'Pirate', text: 'You are an old pirate. Keep your answers short and always talk like a pirate.' },
    { id: 'own', name: 'Your own', text: 'You are ' },
    { id: 'none', name: 'No system prompt', text: '' },
  ],
};

export const prompts = () => PROMPTS[lang];
