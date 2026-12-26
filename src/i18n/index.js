// Deutsch und Englisch. Alle sichtbaren Texte kommen aus t, beim Umschalten zeichnet die App sich neu.
import hoodDe from './hood.de.js';
import hoodEn from './hood.en.js';
import uiDe from './ui.de.js';
import uiEn from './ui.en.js';

export const TEXTS = { de: { ...uiDe, animations: hoodDe }, en: { ...uiEn, animations: hoodEn } };

const STORED = 'lang';
const pick = (value) => (value?.toLowerCase().startsWith('de') ? 'de' : value ? 'en' : null);

/** Reihenfolge: Adresse (?lang=en), letzte Wahl, Sprache des Browsers. */
function initial() {
  if (typeof document === 'undefined') return 'de';
  return pick(new URLSearchParams(location.search).get('lang')) ?? pick(localStorage.getItem(STORED)) ?? pick(navigator.language) ?? 'en';
}

export let lang = initial();
export let t = TEXTS[lang];

export function setLang(next) {
  lang = next;
  t = TEXTS[next];
  if (typeof document === 'undefined') return;
  localStorage.setItem(STORED, next);
  document.documentElement.lang = next;
}
export const num = (n) => n.toLocaleString(t.locale);

if (typeof document !== 'undefined') document.documentElement.lang = lang;
