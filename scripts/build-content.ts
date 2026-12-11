import { existsSync, mkdirSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { deckSchema } from '../src/lib/schema';
import { compileContent, formatProblem } from './compile';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = join(root, 'content');
const outDir = join(root, 'public', 'data');

function writeJsonSchema() {
  const path = join(root, 'schema', 'deck.schema.json');
  const schema = zodToJsonSchema(deckSchema, { $refStrategy: 'none' });
  const json = JSON.stringify(schema, null, 2) + '\n';
  if (existsSync(path) && readFileSync(path, 'utf8') === json) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, json);
}

function build(): boolean {
  const { errors, warnings, files, manifest } = compileContent(contentDir);
  for (const w of warnings) console.warn(`warning: ${formatProblem(w)}`);
  if (errors.length) {
    for (const e of errors) console.error(`error: ${formatProblem(e)}`);
    console.error(`\nContent build failed: ${errors.length} error(s).`);
    return false;
  }
  rmSync(outDir, { recursive: true, force: true });
  // The manifest goes last: the dev server reloads the page when it changes.
  const ordered = [...files].sort(
    ([a], [b]) => Number(a === 'manifest.json') - Number(b === 'manifest.json'),
  );
  for (const [name, text] of ordered) {
    const path = join(outDir, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  writeJsonSchema();
  const decks = manifest.subjects.reduce((n, s) => n + s.decks.length, 0);
  console.log(`Content built: ${manifest.subjects.length} subject(s), ${decks} deck(s).`);
  return true;
}

const ok = build();
if (process.argv.includes('--watch')) {
  let timer: NodeJS.Timeout | undefined;
  watch(contentDir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        build();
      } catch (e) {
        console.error(e);
      }
    }, 200);
  });
  console.log('Watching content/ for changes...');
} else if (!ok) {
  process.exit(1);
}
