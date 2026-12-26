// Zeigt die Antworten des Modells formatiert an. marked zerlegt nur den Text, die Elemente baut Preact.
// So bleibt HTML aus der Antwort sichtbarer Text, und Bilder werden nie geladen.
import { Lexer } from 'marked';

const TAGS = { paragraph: 'p', blockquote: 'blockquote', strong: 'strong', em: 'em', del: 'del' };
const isWebLink = (href) => /^https?:\/\//i.test(href);

function Cells({ tag: Tag, cells }) {
  return (
    <tr>
      {cells.map((c, i) => (
        <Tag key={i} style={c.align ? { textAlign: c.align } : undefined}>
          {c.tokens.map(element)}
        </Tag>
      ))}
    </tr>
  );
}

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
              <Cells tag="th" cells={token.header} />
            </thead>
            <tbody>
              {token.rows.map((row, i) => (
                <Cells key={i} tag="td" cells={row} />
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
      return token.tokens ? children() : token.text;
    }
  }
}

export const markdown = (text) => new Lexer({ gfm: true, breaks: true }).lex(text).map(element);

export const Markdown = ({ text }) => <div class="markdown">{markdown(text)}</div>;
