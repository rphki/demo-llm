// Ablauf der Animationen „Unter der Haube“. Die Texte dazu stehen in src/i18n/hood.de.js und
// hood.en.js, dort hat jeder Schritt an derselben Stelle seinen Text. Gezeichnet wird in Hood.jsx.
//
// Stationen: u = Du, h = Harness, m = Modell, r = Ergebnis, d = Kasten unten (Dokumente oder Werkzeug)
//
// rows: Zeilen, die im Harness liegen können, mit ihrer Farbe
// Ein Schritt:
//   active   leuchtende Station, dort passiert gerade etwas
//   arrow    laufender Pfeil von einer Station zur nächsten, etwa uh oder mr,
//            dazu su und vu: aus den Ablagen für System-Prompt und Verlauf nach oben
//   rows     sichtbare Zeilen, je ein Buchstabe aus "rows" des Ablaufs
//   writes   'result' oder 'model': wo "says" aus den Texten Wort für Wort erscheint
//   bad      falsche Antwort, rot
//   done     fertiges Ergebnis bleibt stehen
//   search   die Suche oder das Werkzeug läuft
//   hit      Fundstelle im Kasten markieren, items = so viele Einträge des Werkzeugs zeigen
//   badge    Schild im Harness: 'without' rot, 'with' grün, stop = der Harness bricht ab
//   shelf    Ablage im Harness hervorheben: sys oder hist, saved = die Runde liegt jetzt auch im Verlauf
//   long     länger stehen lassen
export const FLOWS = {
  harness: {
    rows: { s: 'sys', v: 'hist', q: 'quest' },
    steps: [
      { active: 'h', arrow: 'uh', rows: 'q' },
      { active: 'h', arrow: 'su', rows: 'sq', shelf: 'sys' },
      { active: 'h', arrow: 'vu', rows: 'svq', shelf: 'hist' },
      { active: 'm', arrow: 'hm', rows: 'svq' },
      { active: 'm', arrow: 'mr', rows: 'svq', writes: 'result' },
      { active: 'h', arrow: 'rh', rows: '', shelf: 'hist', saved: true, done: true },
    ],
  },
  rag: {
    hitItem: 1,
    rows: { f: 'docs', q: 'quest' },
    steps: [
      { active: 'h', arrow: 'uh', rows: 'q' },
      { active: 'd', arrow: 'hd', rows: 'q' },
      { active: 'd', rows: 'q', search: true },
      { active: 'h', arrow: 'dh', rows: 'fq', hit: true },
      { active: 'm', arrow: 'hm', rows: 'fq', hit: true },
      { active: 'm', arrow: 'mr', rows: 'fq', hit: true, writes: 'result' },
      { active: 'r', rows: 'fq', hit: true, done: true },
    ],
  },
  tools: {
    rows: { l: 'tool', q: 'quest', c: 'tool', e: 'docs' },
    steps: [
      { active: 'h', arrow: 'uh', rows: 'q' },
      { active: 'h', arrow: 'dh', rows: 'lq' },
      { active: 'm', arrow: 'hm', rows: 'lq' },
      { active: 'm', rows: 'lq', writes: 'model' },
      { active: 'h', arrow: 'mh', rows: 'lqc' },
      { active: 'd', arrow: 'hd', rows: 'lqc', items: 1 },
      { active: 'd', rows: 'lqc', items: 1, search: true },
      { active: 'h', arrow: 'dh', rows: 'lqce', items: 2 },
      { active: 'm', arrow: 'hm', rows: 'lqce', items: 2 },
      { active: 'm', arrow: 'mr', rows: 'lqce', items: 2, writes: 'result' },
      { active: 'r', rows: 'lqce', items: 2, done: true },
    ],
  },
  grounding: {
    rows: { g: 'guard', f: 'docs', q: 'quest' },
    steps: [
      { active: 'h', arrow: 'uh', rows: 'q' },
      { active: 'd', arrow: 'hd', rows: 'q' },
      { active: 'd', rows: 'q', search: true },
      { active: 'h', arrow: 'dh', rows: 'q' },
      { active: 'm', arrow: 'hm', rows: 'q', badge: 'without' },
      { active: 'm', arrow: 'mr', rows: 'q', badge: 'without', writes: 'result', bad: true },
      { active: 'h', rows: 'q', badge: 'with', stop: true },
      { active: 'r', arrow: 'hr', rows: 'q', badge: 'with', writes: 'result' },
      { active: 'h', rows: 'gfq', badge: 'with' },
    ],
  },
  spotlighting: {
    hitItem: 0,
    rows: { g: 'guard', f: 'docs', F: 'docs', q: 'quest' },
    steps: [
      { active: 'h', arrow: 'uh', rows: 'q' },
      { active: 'd', arrow: 'hd', rows: 'q', search: true },
      { active: 'h', arrow: 'dh', rows: 'fq', hit: true },
      { active: 'm', arrow: 'hm', rows: 'fq', hit: true, badge: 'without' },
      { active: 'm', arrow: 'mr', rows: 'fq', hit: true, badge: 'without', writes: 'result', bad: true },
      { active: 'h', rows: 'Fq', hit: true, badge: 'with' },
      { active: 'h', rows: 'gFq', hit: true, badge: 'with' },
      { active: 'm', arrow: 'hm', rows: 'gFq', hit: true, badge: 'with' },
      { active: 'm', arrow: 'mr', rows: 'gFq', hit: true, badge: 'with', writes: 'result' },
      { active: 'r', rows: 'gFq', hit: true, badge: 'with', done: true, long: true },
    ],
  },
};
