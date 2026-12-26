import kantine from './kantine.md?raw';
import material from './material.md?raw';
import protokoll from './protokoll.md?raw';
import reise from './reise.md?raw';
import urlaub from './urlaub.md?raw';

export const SAMPLE_FOLDER = {
  name: 'buero-notizen',
  sample: true,
  files: [
    { name: 'kantine.md', text: kantine },
    { name: 'material.md', text: material },
    { name: 'reise.md', text: reise },
    { name: 'urlaub.md', text: urlaub },
  ],
};
export const SAMPLE_DOCUMENT = { name: 'protokoll.md', text: protokoll.trim() };

// Jede Beispielfrage stellt die Schalter so, dass sie etwas zeigt.
export const EXAMPLES = [
  { q: 'Wer hat die Büroklammer erfunden?', set: { wikipedia: true, searchFolder: false } },
  { q: 'Und wann war das?', set: {} },
  { q: 'Wo liegen unsere Büroklammern?', set: { wikipedia: false, searchFolder: true } },
  { q: 'Wann ist der Betriebsausflug?', set: { wikipedia: false, searchFolder: true } },
  { q: 'Was darf das Hotel kosten?', set: { wikipedia: false, searchFolder: true } },
  { q: 'Was steht im Protokoll?', set: { wikipedia: false, searchFolder: false }, attach: true },
];

export const PROMPTS = [
  { id: 'help', name: 'Hilfreicher Assistent', text: 'Du bist ein hilfreicher Assistent. Antworte kurz und auf Deutsch.' },
  { id: 'pirate', name: 'Pirat', text: 'Du bist ein alter Pirat. Antworte kurz, auf Deutsch und immer in Piratensprache.' },
  { id: 'own', name: 'Eigener', text: 'Du bist ' },
  { id: 'none', name: 'Ohne System-Prompt', text: '' },
];
