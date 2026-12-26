import { describe, expect, it } from 'vitest';
import { markdown } from '../../src/ui/Markdown.jsx';

/** Elemente als kurzer Text, damit sich der Aufbau vergleichen lässt. */
function show(node) {
  if (node === null || node === undefined || node === false) return '';
  if (Array.isArray(node)) return node.map(show).join('');
  if (typeof node !== 'object') return String(node);
  if (typeof node.type === 'function') return show(node.type(node.props));
  const href = node.props.href ? ` ${node.props.href}` : '';
  return `<${node.type}${href}>${show(node.props.children)}</${node.type}>`;
}
const html = (text, sources) => show(markdown(text, sources));

describe('Markdown', () => {
  it('zeigt Absätze, Fettes und Code', () => {
    expect(html('Ein **Token** ist `Text`.\nNeu')).toBe('<p>Ein <strong>Token</strong> ist <code>Text</code>.<br></br>Neu</p>');
    expect(html('```js\nif (a < b) {}\n```')).toBe('<pre><code>if (a < b) {}</code></pre>');
  });
  it('zeigt Überschriften, Listen und Tabellen', () => {
    expect(html('# Titel\n1. eins\n2. zwei\n   - innen')).toBe('<h3>Titel</h3><ol><li>eins</li><li>zwei<ul><li>innen</li></ul></li></ol>');
    expect(html('| a |\n| - |\n| b |')).toContain('<tbody><tr><td>b</td></tr></tbody>');
  });
  it('kommt mit halben Antworten zurecht, während das Modell schreibt', () => {
    const text = '## Titel\n\n**fett** und [Link](https://example.org)\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n```js\nx\n```';
    for (let i = 0; i <= text.length; i++) expect(() => html(text.slice(0, i))).not.toThrow();
  });
  it('lässt HTML und Bilder als Text stehen', () => {
    expect(html('<img src=x onerror=alert(1)>')).toBe('<img src=x onerror=alert(1)>');
    expect(markdown('<img src=x onerror=alert(1)>').every((n) => typeof n === 'string')).toBe(true);
    expect(html('![Bild](https://example.org/a.png)')).toBe('<p>![Bild](https://example.org/a.png)</p>');
  });
  it('verlinkt nur Webadressen', () => {
    expect(html('[a](https://example.org)')).toBe('<p><a https://example.org>a</a></p>');
    expect(html('[a](javascript:alert(1))')).toBe('<p>[a](javascript:alert(1))</p>');
  });
  it('macht aus genannten Quellen Links', () => {
    const sources = [
      { name: 'Büroklammer', href: 'https://de.wikipedia.org/wiki/B' },
      { name: 'mein_text_neu.md', document: 'Hallo' },
    ];
    expect(html('Um 1890 (Quelle: [Büroklammer]).', sources)).toBe('<p>Um 1890 (Quelle: <a https://de.wikipedia.org/wiki/B>Büroklammer</a>).</p>');
    expect(html('**Quelle:** [Wikipedia: Büroklammer]', sources)).toContain('<a https://de.wikipedia.org/wiki/B>');
    expect(html('Siehe [mein_text_neu.md] und [1].', sources)).toBe('<p>Siehe <button>mein_text_neu.md</button> und [1].</p>');
  });
});
