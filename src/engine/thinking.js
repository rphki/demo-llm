// Thinking: Das Modell schreibt vor der Antwort einen Text zwischen <think> und </think>.
const OPEN = '<think>';
const CLOSE = '</think>';

/** Trennt den geschriebenen Text in Nachdenken und Antwort, auch mitten im Schreiben. */
export function splitThinking(text) {
  const start = text.trimStart();
  const end = start.indexOf(CLOSE);
  // Manche Modelle lassen das öffnende Zeichen weg.
  const body = start.startsWith(OPEN) ? start.slice(OPEN.length) : start;
  if (end >= 0) return { thinking: body.slice(0, body.indexOf(CLOSE)).trim(), answer: start.slice(end + CLOSE.length).trim(), open: false };
  if (start.startsWith(OPEN)) return { thinking: body.trim(), answer: '', open: true };
  // Am Anfang kommt das Zeichen womöglich in Stücken an.
  if (start && OPEN.startsWith(start)) return { thinking: '', answer: '', open: true };
  return { thinking: '', answer: start, open: false };
}

/** Der letzte fertige Satz. Solange noch keiner fertig ist, der angefangene. */
export function lastSentence(text) {
  const sentences = text
    .split(/(?<=[.!?:…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const last = sentences.at(-1) ?? '';
  return /[.!?:…]$/.test(last) || sentences.length < 2 ? last : sentences.at(-2);
}
