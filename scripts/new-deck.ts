// npm run new-deck <subject> <deck> [-- --vocab]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slug } from '../src/lib/schema';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const [subject, deck] = args.filter((a) => !a.startsWith('--'));
const valid = (s?: string) => slug.safeParse(s).success;
if (!valid(subject) || !valid(deck) || deck === 'subject') {
  console.error('Usage: npm run new-deck <subject> <deck>\nNames are lowercase: a-z, 0-9, "-", "_".');
  process.exit(2);
}

const dir = join(root, 'content', subject === 'examples' ? '_examples' : subject);
const file = join(dir, `${deck}.json`);
if (existsSync(file)) {
  console.error(`${file} already exists.`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/[-_]/g, ' ');
const save = (path: string, data: unknown) => {
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
  console.log(`Created ${path}`);
};

if (!existsSync(join(dir, 'subject.json'))) {
  save(join(dir, 'subject.json'), { id: subject, title: { en: title(subject) }, icon: '📚', order: 50 });
}

const vocab = args.includes('--vocab') || subject === 'kazakh';
save(
  file,
  vocab
    ? {
        id: deck,
        title: title(deck),
        kind: 'vocab',
        lang: { target: 'kk', native: ['ru', 'en'] },
        cards: [{ id: 'su', kk: 'су', ru: 'вода', en: 'water' }],
      }
    : {
        id: deck,
        title: title(deck),
        description: '',
        cards: [
          {
            id: 'first-card',
            front: [{ type: 'text', value: 'Question with math $E = mc^2$' }],
            back: [{ type: 'tex', value: '\\int_0^1 x \\, dx = \\tfrac{1}{2}' }],
          },
        ],
      },
);
