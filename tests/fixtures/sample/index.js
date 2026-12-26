// Ordner, Dokument und Fragen für die Tests, je Sprache.
import { lang } from '../../../src/i18n/index.js';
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

// Jede Frage stellt die Schalter so, dass sie etwas zeigt.
const EXAMPLES = [
  { id: 'inventor', set: { wikipedia: 'simple', searchFolder: false } },
  { id: 'when', set: {} },
  { id: 'where', set: { wikipedia: 'off', searchFolder: true } },
  { id: 'outing', set: { wikipedia: 'off', searchFolder: true } },
  { id: 'hotel', set: { wikipedia: 'off', searchFolder: true } },
  { id: 'minutes', set: { wikipedia: 'off', searchFolder: false }, attach: true },
];
const examples = (questions) => EXAMPLES.map((e) => ({ ...e, q: questions[e.id] }));
const folder = (name, files) => ({ name, files: Object.entries(files).map(([file, text]) => ({ name: file, text })) });

const SAMPLES = {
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
  },
};

export const samples = () => SAMPLES[lang];

/** Stellt eine Frage samt Schaltern, Ordner und Dokument ein. */
export const prepare = (session, { q, set, attach }) => session.change({ draft: q, folder: samples().folder, ...set, ...(attach && { attachment: samples().document }) });
