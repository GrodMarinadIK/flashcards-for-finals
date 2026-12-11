// Validates content/ and turns it into the JSON the app loads.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { ZodIssue } from 'zod';
import { escapeHtml, renderTex, renderText } from '../src/lib/render';
import {
  genericDeckSchema,
  subjectSchema,
  vocabDeckSchema,
  type Block,
  type BuiltCard,
  type BuiltDeck,
  type GenericDeck,
  type Manifest,
  type ManifestDeck,
  type ManifestSubject,
  type NativeLang,
  type SourceBlock,
  type VocabDeck,
} from '../src/lib/schema';
import { processSvg } from './svg';

export interface Problem {
  file: string;
  where?: string;
  message: string;
  fix?: string;
}

export interface Report {
  errors: Problem[];
  warnings: Problem[];
}

export const formatProblem = (p: Problem) =>
  `${p.file}${p.where ? ` > ${p.where}` : ''}\n    ${p.message}${p.fix ? `\n    Fix: ${p.fix}` : ''}`;

const BACKSLASH_FIX = 'in JSON every LaTeX backslash must be doubled: write "\\\\frac", not "\\frac".';

function readJson(path: string, file: string, report: Report): unknown {
  let raw = '';
  try {
    raw = readFileSync(path, 'utf8').replace(/^﻿/, '');
    return JSON.parse(raw);
  } catch (e) {
    const message = (e as Error).message;
    const fix = raw.trimStart().startsWith('```')
      ? 'delete the ``` lines around the JSON.'
      : /escape/i.test(message)
        ? BACKSLASH_FIX
        : 'look for a trailing comma, a comment, a missing quote or an unescaped backslash.';
    report.errors.push({ file, message: `Not valid JSON: ${message}`, fix });
    return undefined;
  }
}

/** Describes a path like ["cards", 2, "front", 0, "value"] as `card "x" > front[0].value`. */
function describePath(data: unknown, path: (string | number)[]): string {
  let rest = path;
  let prefix = '';
  if (path[0] === 'cards' && typeof path[1] === 'number') {
    const id = (data as { cards?: { id?: unknown }[] }).cards?.[path[1]]?.id;
    prefix = typeof id === 'string' ? `card "${id}"` : `card #${path[1] + 1}`;
    rest = path.slice(2);
  }
  const tail = rest.reduce<string>(
    (s, p) => (typeof p === 'number' ? `${s}[${p}]` : s ? `${s}.${p}` : p),
    '',
  );
  return [prefix, tail].filter(Boolean).join(' > ');
}

function schemaProblems(file: string, data: unknown, issues: ZodIssue[]): Problem[] {
  return issues.map((issue) => {
    let fix: string | undefined;
    if (issue.code === 'unrecognized_keys') fix = 'remove it or check the spelling.';
    if (issue.code === 'invalid_union_discriminator') fix = 'block "type" is text, tex, svg or hint.';
    return { file, where: describePath(data, issue.path), message: issue.message, fix };
  });
}

/** A single backslash that happens to be a valid JSON escape (\f, \t, \b, \r, \n) parses silently. */
function findEscapeAccidents(value: unknown, path: (string | number)[], out: (string | number)[][]) {
  if (typeof value === 'string') {
    const inMath = value.match(/\$[^$]*\$/g)?.join('') ?? '';
    const isTex = path.at(-1) === 'value' && /[\\^_{}]/.test(value);
    if (
      /[\u0008\u000b\u000c\t]|\r(?!\n)/.test(value) ||
      /\n(abla|u(?![a-z])|eq(?![a-z])|ot(?![a-z])|eg(?![a-z]))/.test(isTex ? value : inMath)
    ) {
      out.push(path);
    }
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k !== '_comment') findEscapeAccidents(v, [...path, Array.isArray(value) ? Number(k) : k], out);
    }
  }
}

// Latin letters that look like Cyrillic ones.
const LOOKALIKES = /[aceopxyiABCEHKMOPTXIh]/;

export function suspiciousLatin(text: string): string[] {
  return (text.match(/\p{L}+/gu) ?? []).filter((word) => {
    if (!/\p{Script=Latin}/u.test(word)) return false;
    if (/\p{Script=Cyrillic}/u.test(word)) return true;
    return [...word].every((ch) => LOOKALIKES.test(ch));
  });
}

interface DeckContext {
  file: string;
  /** Folder that "src" paths are relative to. */
  assetRoot: string;
  prefix: string;
  report: Report;
}

function renderBlock(block: SourceBlock, ctx: DeckContext, where: string): Block | undefined {
  try {
    if (block.type === 'tex') return { type: 'tex', html: renderTex(block.value, true) };
    if (block.type === 'text' || block.type === 'hint') {
      return { type: block.type, html: renderText(block.value) };
    }
    const path = resolve(ctx.assetRoot, block.src);
    const inside = relative(ctx.assetRoot, path);
    if (inside.startsWith(`..${sep}`) || isAbsolute(inside) || !path.endsWith('.svg')) {
      throw new Error(`"${block.src}" must be an .svg file inside the subject folder`);
    }
    if (!existsSync(path)) {
      ctx.report.errors.push({
        file: ctx.file,
        where,
        message: `Missing SVG file: ${block.src}`,
        fix: `put it at ${relative(process.cwd(), path).split(sep).join('/')} or remove the block.`,
      });
      return undefined;
    }
    const prefix = `${ctx.prefix}-${where.replace(/[^a-z0-9]+/gi, '-')}`;
    return {
      type: 'svg',
      html: processSvg(readFileSync(path, 'utf8'), prefix),
      alt: block.alt,
      caption: block.caption ? renderText(block.caption, true) : undefined,
    };
  } catch (e) {
    const message = (e as Error).message;
    const isMath = block.type !== 'svg';
    ctx.report.errors.push({
      file: ctx.file,
      where,
      message: isMath ? message : `Bad SVG ${block.src}: ${message}`,
      fix: isMath ? `check the LaTeX. Only KaTeX commands work, and ${BACKSLASH_FIX}` : undefined,
    });
    return undefined;
  }
}

function buildGeneric(deck: GenericDeck, ctx: DeckContext): BuiltCard[] {
  return deck.cards.flatMap((card) => {
    const faceOf = (side: 'front' | 'back') =>
      card[side]
        .map((b, i) => renderBlock(b, ctx, `card "${card.id}" > ${side}[${i}]`))
        .filter((b): b is Block => !!b);
    const front = faceOf('front');
    const back = faceOf('back');
    const cards: BuiltCard[] = [{ key: card.id, front, back }];
    if (card.reversible) cards.push({ key: `${card.id}#rev`, front: back, back: front });
    return cards;
  });
}

function buildVocab(deck: VocabDeck, ctx: DeckContext): BuiltCard[] {
  const langs = deck.lang.native;
  return deck.cards.flatMap((card) => {
    const where = `card "${card.id}"`;
    for (const lang of langs) {
      if (!card[lang]) {
        ctx.report.errors.push({
          file: ctx.file,
          where,
          message: `Missing "${lang}" translation.`,
          fix: `add "${lang}", or remove it from lang.native.`,
        });
      }
    }
    for (const [field, value] of [['kk', card.kk], ['example.kk', card.example?.kk]] as const) {
      const bad = value ? suspiciousLatin(value) : [];
      if (bad.length) {
        ctx.report.warnings.push({
          file: ctx.file,
          where: `${where} > ${field}`,
          message: `Latin letters in Kazakh text: ${bad.map((w) => `"${w}"`).join(', ')}.`,
          fix: 'retype those letters with a Kazakh keyboard.',
        });
      }
    }

    const plain = (cls: string, value: string, lang?: NativeLang, htmlLang = lang as string): Block => ({
      type: 'text',
      html: `<p class="${cls}"${htmlLang ? ` lang="${htmlLang}"` : ''}>${escapeHtml(value)}</p>`,
      lang,
    });
    const word = [plain('word', card.kk, undefined, 'kk')];
    if (card.latin) word.push(plain('latin', card.latin));
    const translations = langs.filter((l) => card[l]).map((l) => plain('word', card[l]!, l));
    const pos = card.pos ? [plain('pos', card.pos)] : [];
    const extra: Block[] = [];
    if (card.example) {
      extra.push(plain('example', card.example.kk, undefined, 'kk'));
      for (const l of langs) {
        if (card.example[l]) extra.push(plain('example-translation', card.example[l]!, l));
      }
    }
    if (card.note) extra.push(plain('note', card.note));

    return [
      { key: `${card.id}#fwd`, front: word, back: [...translations, ...pos, ...extra], speakFront: card.kk },
      { key: `${card.id}#rev`, front: [...translations, ...pos], back: [...word, ...extra], speakBack: card.kk },
    ];
  });
}

export function compileDeck(
  path: string,
  file: string,
  assetRoot: string,
  prefix: string,
  report: Report,
): { built: BuiltDeck; meta: Omit<ManifestDeck, 'hash'> } | undefined {
  const data = readJson(path, file, report);
  if (data === undefined) return;
  const isVocab = (data as { kind?: unknown } | null)?.kind === 'vocab';

  const accidents: (string | number)[][] = [];
  findEscapeAccidents(data, [], accidents);
  for (const p of accidents) {
    report.errors.push({
      file,
      where: describePath(data, p),
      message: 'Contains a control character, which usually means a LaTeX backslash was not doubled.',
      fix: BACKSLASH_FIX,
    });
  }

  const parsed = (isVocab ? vocabDeckSchema : genericDeckSchema).safeParse(data);
  if (!parsed.success) {
    report.errors.push(...schemaProblems(file, data, parsed.error.issues));
    return;
  }
  const deck = parsed.data;

  if (deck.id !== basename(path, '.json')) {
    report.errors.push({
      file,
      where: 'id',
      message: `Deck id "${deck.id}" does not match the file name.`,
      fix: `set "id" to "${basename(path, '.json')}" or rename the file to ${deck.id}.json.`,
    });
  }
  const seen = new Set<string>();
  for (const card of deck.cards) {
    if (seen.has(card.id)) {
      report.errors.push({
        file,
        where: `card "${card.id}"`,
        message: 'Duplicate card ID.',
        fix: 'give every card in the deck its own id.',
      });
    }
    seen.add(card.id);
  }

  const ctx: DeckContext = { file, assetRoot, prefix, report };
  const cards = 'kind' in deck ? buildVocab(deck, ctx) : buildGeneric(deck, ctx);
  return {
    built: { id: deck.id, title: deck.title, cards },
    meta: {
      id: deck.id,
      title: deck.title,
      description: deck.description,
      tags: deck.tags,
      vocab: isVocab,
      keys: cards.map((c) => c.key),
    },
  };
}

export interface Compiled extends Report {
  manifest: Manifest;
  /** Output path relative to public/data -> file contents. */
  files: Map<string, string>;
}

export function compileContent(contentDir: string): Compiled {
  const report: Report = { errors: [], warnings: [] };
  const files = new Map<string, string>();
  const subjects: ManifestSubject[] = [];
  const show = (...parts: string[]) => ['content', ...parts].join('/');

  const folders = readdirSync(contentDir).filter((n) => statSync(join(contentDir, n)).isDirectory());
  for (const folder of folders.sort()) {
    const dir = join(contentDir, folder);
    const subjectFile = show(folder, 'subject.json');
    if (!existsSync(join(dir, 'subject.json'))) {
      report.errors.push({ file: subjectFile, message: 'Missing subject.json.', fix: 'copy one from another subject folder.' });
      continue;
    }
    const data = readJson(join(dir, 'subject.json'), subjectFile, report);
    if (data === undefined) continue;
    const parsed = subjectSchema.safeParse(data);
    if (!parsed.success) {
      report.errors.push(...schemaProblems(subjectFile, data, parsed.error.issues));
      continue;
    }
    const subject = parsed.data;
    // "_examples" holds the subject "examples".
    if (subject.id !== folder.replace(/^_/, '')) {
      report.errors.push({ file: subjectFile, where: 'id', message: `Subject id "${subject.id}" does not match the folder "${folder}".` });
      continue;
    }
    if (subjects.some((s) => s.id === subject.id)) {
      report.errors.push({ file: subjectFile, message: `Duplicate subject id "${subject.id}".` });
      continue;
    }

    const decks: ManifestDeck[] = [];
    for (const name of readdirSync(dir).sort()) {
      if (!name.endsWith('.json') || name === 'subject.json') continue;
      const prefix = `${subject.id}-${basename(name, '.json')}`;
      const result = compileDeck(join(dir, name), show(folder, name), dir, prefix, report);
      if (!result) continue;
      const json = JSON.stringify(result.built);
      files.set(`${subject.id}/${result.meta.id}.json`, json);
      decks.push({ ...result.meta, hash: createHash('sha256').update(json).digest('hex').slice(0, 10) });
    }
    subjects.push({ id: subject.id, title: subject.title, icon: subject.icon, order: subject.order ?? 100, decks });
  }

  subjects.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const manifest: Manifest = { subjects };
  files.set('manifest.json', JSON.stringify(manifest));
  return { ...report, manifest, files };
}

/** Used by `npm run validate`: checks one deck, wherever it is. */
export function validateFile(path: string): Report {
  const report: Report = { errors: [], warnings: [] };
  const full = resolve(path);
  const file = relative(process.cwd(), full).split(sep).join('/');
  if (!existsSync(full)) {
    report.errors.push({ file, message: 'File not found.' });
  } else if (basename(full) === 'subject.json') {
    const data = readJson(full, file, report);
    const parsed = subjectSchema.safeParse(data);
    if (data !== undefined && !parsed.success) report.errors.push(...schemaProblems(file, data, parsed.error.issues));
  } else {
    compileDeck(full, file, dirname(full), 'check', report);
  }
  return report;
}
