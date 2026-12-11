// Markdown + KaTeX to HTML. Used by the build script, and lazy-loaded by the editor page.
import katex from 'katex';
import { Marked } from 'marked';

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderTex(tex: string, display: boolean): string {
  return katex.renderToString(tex, {
    displayMode: display,
    throwOnError: true,
    output: 'html',
    strict: 'ignore',
  });
}

const marked = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    // Raw HTML in card text is shown literally, never executed.
    html: ({ text }) => escapeHtml(text),
    image: ({ text }) => escapeHtml(text),
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      return /^(https?:|mailto:)/i.test(href)
        ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : label;
    },
  },
});

/** Cuts math out before markdown sees it, so "_" and "*" inside formulas survive. */
function extractMath(source: string) {
  const math: { tex: string; display: boolean }[] = [];
  let out = '';
  let i = 0;
  while (i < source.length) {
    if (source[i] === '\\' && source[i + 1] === '$') {
      out += '&#36;';
      i += 2;
    } else if (source[i] === '`') {
      const ticks = /^`+/.exec(source.slice(i))![0];
      const end = source.indexOf(ticks, i + ticks.length);
      const stop = end < 0 ? i + ticks.length : end + ticks.length;
      out += source.slice(i, stop);
      i = stop;
    } else if (source[i] === '$') {
      const delim = source[i + 1] === '$' ? '$$' : '$';
      let end = i + delim.length;
      while (end < source.length && !source.startsWith(delim, end)) {
        end += source[end] === '\\' ? 2 : 1;
      }
      if (end >= source.length) {
        throw new Error(`Unclosed "${delim}" math. For a literal dollar sign write \\\\$ in JSON.`);
      }
      out += `${math.length}`;
      math.push({ tex: source.slice(i + delim.length, end), display: delim === '$$' });
      i = end + delim.length;
    } else {
      out += source[i++];
    }
  }
  return { text: out, math };
}

export function renderText(source: string, inline = false): string {
  const { text, math } = extractMath(source);
  const html = (inline ? marked.parseInline(text) : marked.parse(text)) as string;
  return html.trim().replace(/(\d+)/g, (_, n) => {
    const m = math[Number(n)];
    return renderTex(m.tex, m.display);
  });
}
