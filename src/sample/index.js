// Beispielordner, Beispielfragen und System-Prompts je Sprache.
import { lang } from '../i18n/index.js';
import kantine from './de/kantine.md?raw';
import material from './de/material.md?raw';
import protokoll from './de/protokoll.md?raw';
import reise from './de/reise.md?raw';
import urlaub from './de/urlaub.md?raw';
import canteen from './en/canteen.md?raw';
import minutes from './en/minutes.md?raw';
import supplies from './en/supplies.md?raw';
import travel from './en/travel.md?raw';
import vacation from './en/vacation.md?raw';

// Jede Beispielfrage stellt die Schalter so, dass sie etwas zeigt.
const EXAMPLES = [
  { id: 'inventor', set: { wikipedia: true, searchFolder: false } },
  { id: 'when', set: {} },
  { id: 'where', set: { wikipedia: false, searchFolder: true } },
  { id: 'outing', set: { wikipedia: false, searchFolder: true } },
  { id: 'hotel', set: { wikipedia: false, searchFolder: true } },
  { id: 'minutes', set: { wikipedia: false, searchFolder: false }, attach: true },
];
const examples = (questions) => EXAMPLES.map((e) => ({ ...e, q: questions[e.id] }));
const folder = (name, files) => ({ name, sample: true, files: Object.entries(files).map(([file, text]) => ({ name: file, text })) });

export const SAMPLES = {
  de: {
    folder: folder('buero-notizen', { 'kantine.md': kantine, 'material.md': material, 'reise.md': reise, 'urlaub.md': urlaub }),
    document: { name: 'protokoll.md', text: protokoll.trim() },
    examples: examples({
      inventor: 'Wer hat die Büroklammer erfunden?',
      when: 'Und wann war das?',
      where: 'Wo liegen unsere Büroklammern?',
      outing: 'Wann ist der Betriebsausflug?',
      hotel: 'Was darf das Hotel kosten?',
      minutes: 'Was steht im Protokoll?',
    }),
    prompts: [
      { id: 'help', name: 'Hilfreicher Assistent', text: 'Du bist ein hilfreicher Assistent. Antworte kurz und auf Deutsch.' },
      { id: 'pirate', name: 'Pirat', text: 'Du bist ein alter Pirat. Antworte kurz, auf Deutsch und immer in Piratensprache.' },
      { id: 'own', name: 'Eigener', text: 'Du bist ' },
      { id: 'none', name: 'Ohne System-Prompt', text: '' },
    ],
  },
  en: {
    folder: folder('office-notes', { 'canteen.md': canteen, 'supplies.md': supplies, 'travel.md': travel, 'vacation.md': vacation }),
    document: { name: 'minutes.md', text: minutes.trim() },
    examples: examples({
      inventor: 'Who invented the paper clip?',
      when: 'And when was that?',
      where: 'Where are our paper clips?',
      outing: 'When is the company outing?',
      hotel: 'How much may a hotel cost?',
      minutes: 'What do the minutes say?',
    }),
    prompts: [
      { id: 'help', name: 'Helpful assistant', text: 'You are a helpful assistant. Keep your answers short.' },
      { id: 'pirate', name: 'Pirate', text: 'You are an old pirate. Keep your answers short and always talk like a pirate.' },
      { id: 'own', name: 'Your own', text: 'You are ' },
      { id: 'none', name: 'No system prompt', text: '' },
    ],
  },
};

export const samples = () => SAMPLES[lang];
