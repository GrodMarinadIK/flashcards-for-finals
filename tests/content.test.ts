import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compileContent, formatProblem, suspiciousLatin, validateFile } from '../scripts/compile';
import { processSvg } from '../scripts/svg';
import { renderText } from '../src/lib/render';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function content(files: Record<string, unknown>) {
  const root = mkdtempSync(join(tmpdir(), 'fc-'));
  dirs.push(root);
  const all = { 'physics/subject.json': { id: 'physics', title: { en: 'Physics' } }, ...files };
  for (const [name, data] of Object.entries(all)) {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, typeof data === 'string' ? data : JSON.stringify(data));
  }
  return root;
}

const card = (id: string, value = 'x') => ({
  id,
  front: [{ type: 'text', value }],
  back: [{ type: 'text', value: 'y' }],
});
const deck = (cards: unknown[], id = 'optics') => ({ id, title: 'Optics', cards });
const errorsOf = (cards: unknown[]) =>
  compileContent(content({ 'physics/optics.json': deck(cards) })).errors.map(formatProblem).join('\n');

describe('content build', () => {
  it('builds the repository content, examples included', () => {
    const result = compileContent(resolve('content'));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    const examples = result.manifest.subjects.find((s) => s.id === 'examples')!;
    expect(examples.decks.map((d) => d.id)).toEqual(['example-flashcard-module', 'example-vocab-module']);
    expect(examples.decks[1].keys).toContain('qoi#rev');
  });

  it('picks up a new deck file with no other changes', () => {
    const result = compileContent(content({ 'physics/optics.json': deck([card('a')]) }));
    expect(result.manifest.subjects[0].decks[0].keys).toEqual(['a']);
    expect(result.files.has('physics/optics.json')).toBe(true);
  });

  it('names the file and card on bad LaTeX', () => {
    const message = errorsOf([card('bad', '$\\frac{1}{$')]);
    expect(message).toContain('content/physics/optics.json > card "bad" > front[0]');
    expect(message).toContain('KaTeX parse error');
  });

  it('reports a missing SVG', () => {
    const bad = { ...card('a'), front: [{ type: 'svg', src: 'assets/no.svg', alt: 'n' }] };
    expect(errorsOf([bad])).toContain('Missing SVG file: assets/no.svg');
  });

  it('refuses SVG paths outside the subject folder', () => {
    const bad = { ...card('a'), front: [{ type: 'svg', src: '../x.svg', alt: 'n' }] };
    expect(errorsOf([bad])).toContain('inside the subject folder');
  });

  it('reports duplicate card ids', () => {
    expect(errorsOf([card('a'), card('a')])).toContain('Duplicate card ID');
  });

  it('catches a single backslash that is still valid JSON', () => {
    const single = '{"id":"optics","title":"O","cards":[{"id":"a","front":[{"type":"tex","value":"\\frac{1}{2}"}],"back":[{"type":"text","value":"$\\theta$"}]}]}';
    const result = compileContent(content({ 'physics/optics.json': single }));
    expect(result.errors.filter((e) => e.message.includes('backslash'))).toHaveLength(2);
  });

  it('explains invalid JSON and pasted code fences', () => {
    const [invalid] = compileContent(content({ 'physics/optics.json': '{"a":"\\vec"}' })).errors;
    expect(invalid.fix).toContain('doubled');
    const [fenced] = compileContent(content({ 'physics/optics.json': '```json\n{}\n```' })).errors;
    expect(fenced.fix).toContain('```');
  });

  it('rejects misspelled fields', () => {
    expect(errorsOf([{ ...card('a'), reversable: true }])).toContain('reversable');
  });

  it('validates a single file', () => {
    const root = content({ 'physics/optics.json': deck([card('a')], 'wrong') });
    const { errors } = validateFile(join(root, 'physics/optics.json'));
    expect(errors[0].message).toContain('does not match the file name');
  });

  it('warns about Latin look-alikes in Kazakh', () => {
    expect(suspiciousLatin('мыcық')).toEqual(['мыcық']); // Latin "c"
    expect(suspiciousLatin('мысық, қой, ә ғ қ ң ө ұ ү һ і')).toEqual([]);
    expect(suspiciousLatin('o')).toEqual(['o']);
    expect(suspiciousLatin('Windows туралы')).toEqual([]);
  });
});

describe('text rendering', () => {
  it('renders math and markdown without mixing them up', () => {
    const html = renderText('**bold** $a_1 * b_2$ costs \\$5 and `$x$`');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('class="katex"');
    expect(html).not.toContain('<em>');
    expect(html).toContain('<code>$x$</code>');
  });

  it('escapes raw HTML and unsafe links', () => {
    expect(renderText('<img src=x onerror=alert(1)>')).not.toContain('<img');
    expect(renderText('[x](javascript:alert(1))')).not.toContain('javascript:');
  });

  it('rejects unclosed math', () => {
    expect(() => renderText('costs $5')).toThrow('Unclosed');
  });
});

describe('SVG processing', () => {
  const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${inner}</svg>`;

  it('strips scripts, handlers and external or javascript: links', () => {
    const out = processSvg(
      svg('<script>alert(1)</script><a href="java&#x09;script:alert(1)"><path d="M0 0h9" onclick="x()" stroke="currentColor"/></a><image href="https://e.com/x.png"/>'),
      'p',
    );
    expect(out).not.toMatch(/script|onclick|e\.com/i);
    expect(out).toContain('currentColor');
  });

  it('keeps a viewBox, drops fixed size and prefixes ids', () => {
    const out = processSvg(svg('<defs><marker id="a"><path d="M0 0h1"/></marker></defs><path d="M0 0h9" stroke="red" marker-end="url(#a)"/>'), 'deck-card');
    expect(out).toContain('viewBox="0 0 10 10"');
    expect(out).not.toMatch(/<svg[^>]* width=/);
    expect(out).toContain('url(#deck-card-a)');
  });
});

describe('docs', () => {
  it('the ChatGPT prompt quotes the current example files', async () => {
    const { readFileSync } = await import('node:fs');
    const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
    const prompt = read('docs/CHATGPT_PROMPT.md');
    for (const name of ['example-flashcard-module', 'example-vocab-module']) {
      expect(prompt).toContain(read(`content/_examples/${name}.json`));
    }
  });
});
