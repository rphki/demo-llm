import { describe, expect, it } from 'vitest';
import { FLOWS } from '../../src/hood/flows.js';
import { TEXTS } from '../../src/i18n/index.js';
import { SAMPLES } from '../../src/sample/index.js';

/** Aufbau ohne die Texte selbst: Schlüssel, Listenlängen und Typen. */
const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v);

describe('Deutsch und Englisch', () => {
  it('haben dieselben Texte', () => {
    const { animations: de, ...uiDe } = TEXTS.de;
    const { animations: en, ...uiEn } = TEXTS.en;
    expect(shape(uiEn)).toEqual(shape(uiDe));
    expect(Object.keys(en)).toEqual(Object.keys(de));
  });
  it.each(['de', 'en'])('haben zu jedem Schritt der Animationen einen Text (%s)', (lang) => {
    const { animations } = TEXTS[lang];
    for (const [tab, flow] of Object.entries(FLOWS)) {
      expect(animations[tab].steps, tab).toHaveLength(flow.steps.length);
      expect(Object.keys(animations[tab].rows).sort()).toEqual(Object.keys(flow.rows).sort());
      flow.steps.forEach((step, i) => expect(!!animations[tab].steps[i][2], `${tab} ${i}`).toBe(!!step.writes));
    }
    expect(animations.loop.picks).toHaveLength(animations.loop.rounds.length);
  });
  it('haben dieselben Beispielfragen und System-Prompts', () => {
    const ids = (list) => list.map((x) => x.id);
    expect(ids(SAMPLES.en.examples)).toEqual(ids(SAMPLES.de.examples));
    expect(ids(SAMPLES.en.prompts)).toEqual(ids(SAMPLES.de.prompts));
  });
});
