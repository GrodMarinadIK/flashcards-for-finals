// Builds a study queue from the selected decks. Pure functions, no browser APIs.
import type { Daily, Progress, Settings } from './storage';

export type Mode = 'learn' | 'review' | 'cram';

export interface SessionDeck {
  /** "<subject>/<deck>" */
  ref: string;
  vocab: boolean;
  /** Card keys inside the deck, e.g. "mysyq#fwd". */
  keys: string[];
}

export interface Options {
  progress: Progress;
  settings: Pick<Settings, 'direction' | 'newPerDay' | 'reviewsPerDay'>;
  daily: Daily;
  now?: Date;
  random?: () => number;
}

/** Full progress keys, "<subject>/<deck>/<cardId>[#fwd|#rev]", allowed by the direction setting. */
function cardKeys(deck: SessionDeck, direction: Settings['direction']): string[] {
  const keys =
    deck.vocab && (direction === 'fwd' || direction === 'rev')
      ? deck.keys.filter((k) => k.endsWith(`#${direction}`))
      : deck.keys;
  return keys.map((k) => `${deck.ref}/${k}`);
}

const word = (key: string) => key.replace(/#(fwd|rev)$/, '');
const isReverse = (key: string) => key.endsWith('#rev');

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const isNew = (progress: Progress) => (key: string) => !progress[key];
const isDue = (progress: Progress, now: Date) => (key: string) =>
  !!progress[key] && Date.parse(progress[key].due) <= now.getTime();

/** In "mixed" direction each vocab word shows up once, in a random direction. */
function onePerWord(deck: SessionDeck, keys: string[], o: Options): string[] {
  if (!deck.vocab || o.settings.direction !== 'mixed') return keys;
  const byWord = new Map<string, string[]>();
  for (const key of keys) byWord.set(word(key), [...(byWord.get(word(key)) ?? []), key]);
  const random = o.random ?? Math.random;
  return [...byWord.values()].map((group) => group[Math.floor(random() * group.length)]);
}

export function counts(deck: SessionDeck, o: Options) {
  const now = o.now ?? new Date();
  const keys = cardKeys(deck, o.settings.direction);
  const units = (list: string[]) =>
    deck.vocab && o.settings.direction === 'mixed' ? new Set(list.map(word)).size : list.length;
  return {
    new: units(keys.filter(isNew(o.progress))),
    due: units(keys.filter(isDue(o.progress, now))),
    total: units(keys),
  };
}

export function buildQueue(decks: SessionDeck[], mode: Mode, o: Options): string[] {
  const now = o.now ?? new Date();
  const matching = (deck: SessionDeck) => {
    const keys = cardKeys(deck, o.settings.direction);
    const filtered =
      mode === 'learn'
        ? keys.filter(isNew(o.progress))
        : mode === 'review'
          ? keys.filter(isDue(o.progress, now))
          : keys;
    return onePerWord(deck, filtered, o);
  };

  if (mode === 'cram') return shuffle(decks.flatMap(matching), o.random);
  if (mode === 'review') {
    const limit = Math.max(0, o.settings.reviewsPerDay - o.daily.review);
    return shuffle(decks.flatMap(matching), o.random).slice(0, limit);
  }

  // Learn: round-robin across decks, up to what is left of today's new cards.
  const limit = Math.max(0, o.settings.newPerDay - o.daily.new);
  const lists = decks.map(matching);
  const picked: string[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest && picked.length < limit; i++) {
    for (const list of lists) {
      if (i < list.length && picked.length < limit) picked.push(list[i]);
    }
  }
  // Reverse cards go last so a word's two directions aren't back to back.
  return picked.sort((a, b) => Number(isReverse(a)) - Number(isReverse(b)));
}

/** Puts a failed card a few places ahead so it returns later in the same session. */
export function requeue<T>(queue: T[], item: T, gap = 4): T[] {
  const at = Math.min(gap, queue.length);
  return [...queue.slice(0, at), item, ...queue.slice(at)];
}
