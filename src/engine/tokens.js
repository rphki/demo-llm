// Ohne weitere Importe, damit sich die Datei für den Worker nicht mit jeder Textänderung ändert.
/**
 * Tokens je Teil. Gezählt wird der wachsende Gesamttext, damit die Summe genau stimmt,
 * auch wenn ein Token über die Grenze zweier Teile reicht.
 * @param {(text: string) => number} count
 */
export function countParts(parts, count) {
  let text = '';
  let before = 0;
  return parts.map((p) => {
    text += p.text;
    const n = count(text);
    const own = n - before;
    before = n;
    return own;
  });
}
