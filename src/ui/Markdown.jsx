// Zeigt die Antworten des Modells formatiert an. marked zerlegt nur den Text, die Elemente baut Preact.
// So bleibt HTML aus der Antwort sichtbarer Text, und Bilder werden nie geladen.
import { Lexer } from 'marked';
import { SourceLink } from './SourceLink.jsx';

const TAGS = { paragraph: 'p', blockquote: 'blockquote', strong: 'strong', em: 'em', del: 'del' };
const isWebLink = (href) => /^https?:\/\//i.test(href);

const plain = (name) => name.replace(/^wikipedia:\s*|,\s*wikipedia$/i, '').trim().toLowerCase();

/** Macht aus „[Name]“ einen Link, wenn eine Quelle im Kontext so heißt. */
function cite(text, sources) {
  return text.split(/(\[[^[\]]+\])/).map((piece, i) => {
    const source = i % 2 ? sources.find((s) => plain(s.name) === plain(piece.slice(1, -1))) : null;
    return source ? (
      <SourceLink key={i} source={source}>
        {source.name}
      </SourceLink>
    ) : (
      piece
    );
  });
}

export function markdown(text, sources = []) {
  const cell = (Tag) => (c, i) => (
    <Tag key={i} style={c.align ? { textAlign: c.align } : undefined}>
      {c.tokens.map(element)}
    </Tag>
  );

  function element(token, key) {
    const children = () => token.tokens.map(element);
    switch (token.type) {
      case 'space':
      case 'def':
        return null;
      case 'br':
        return <br key={key} />;
      case 'hr':
        return <hr key={key} />;
      case 'heading': {
        // Die Seite hat eigene Überschriften bis h2.
        const Tag = `h${Math.min(token.depth + 2, 6)}`;
        return <Tag key={key}>{children()}</Tag>;
      }
      case 'code':
        return (
          <pre key={key}>
            <code>{token.text}</code>
          </pre>
        );
      case 'codespan':
        return <code key={key}>{token.text}</code>;
      case 'list': {
        const Tag = token.ordered ? 'ol' : 'ul';
        return (
          <Tag key={key} start={token.ordered ? token.start : undefined}>
            {token.items.map((item, i) => (
              <li key={i}>{item.tokens.map(element)}</li>
            ))}
          </Tag>
        );
      }
      case 'checkbox':
        return token.checked ? '☑ ' : '☐ ';
      case 'table':
        return (
          <div key={key} class="table">
            <table>
              <thead>
                <tr>{token.header.map(cell('th'))}</tr>
              </thead>
              <tbody>
                {token.rows.map((row, i) => (
                  <tr key={i}>{row.map(cell('td'))}</tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'link':
        return isWebLink(token.href) ? (
          <a key={key} href={token.href} title={token.href} target="_blank" rel="noopener noreferrer">
            {children()}
          </a>
        ) : (
          token.raw
        );
      case 'image':
      case 'html':
        return token.raw;
      default: {
        const Tag = TAGS[token.type];
        if (Tag) return <Tag key={key}>{children()}</Tag>;
        return token.tokens ? children() : cite(token.text, sources);
      }
    }
  }

  return new Lexer({ gfm: true, breaks: true }).lex(text).map(element);
}

export const Markdown = ({ text, sources }) => <div class="markdown">{markdown(text, sources)}</div>;
