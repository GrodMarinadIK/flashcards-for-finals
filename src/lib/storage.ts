// Progress and settings in localStorage, plus export/import.
import type { NativeLang } from './schema';

export interface CardState {
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: string;
}

export type Progress = Record<string, CardState>;

export interface Settings {
  newPerDay: number;
  reviewsPerDay: number;
  direction: 'fwd' | 'rev' | 'both' | 'mixed';
  langs: 'ru' | 'en' | 'both';
  theme: 'light' | 'dark' | 'system';
  fontSize: number;
  showExamples: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 20,
  reviewsPerDay: 200,
  direction: 'both',
  langs: 'both',
  theme: 'system',
  fontSize: 100,
  showExamples: true,
};

/** How many cards were introduced / reviewed today, for the daily limits. */
export interface Daily {
  date: string;
  new: number;
  review: number;
}

const PROGRESS = 'fc:v1:progress';
const SETTINGS = 'fc:v1:settings';
const DAILY = 'fc:v1:daily';

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses to store (private mode, quota). */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function isCardState(v: unknown): v is CardState {
  if (!isObject(v)) return false;
  const date = (d: unknown) => typeof d === 'string' && !Number.isNaN(Date.parse(d));
  const numbers = ['stability', 'difficulty', 'scheduled_days', 'learning_steps', 'reps', 'lapses', 'state'];
  return (
    date(v.due) &&
    (v.last_review === undefined || date(v.last_review)) &&
    numbers.every((k) => Number.isFinite(v[k]))
  );
}

const validStates = (v: unknown): Progress =>
  isObject(v) ? (Object.fromEntries(Object.entries(v).filter(([, s]) => isCardState(s))) as Progress) : {};

export const loadProgress = (): Progress => validStates(read(PROGRESS));

export function saveCard(key: string, state: CardState): boolean {
  // Re-read so a second open tab doesn't get overwritten.
  return write(PROGRESS, { ...loadProgress(), [key]: state });
}

export function normalizeSettings(value: unknown): Settings {
  const v = isObject(value) ? value : {};
  const d = DEFAULT_SETTINGS;
  const int = (x: unknown, fallback: number, min: number, max: number) =>
    typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x))) : fallback;
  const oneOf = <T extends string>(x: unknown, options: readonly T[], fallback: T) =>
    options.includes(x as T) ? (x as T) : fallback;
  return {
    newPerDay: int(v.newPerDay, d.newPerDay, 0, 9999),
    reviewsPerDay: int(v.reviewsPerDay, d.reviewsPerDay, 0, 9999),
    direction: oneOf(v.direction, ['fwd', 'rev', 'both', 'mixed'], d.direction),
    langs: oneOf(v.langs, ['ru', 'en', 'both'], d.langs),
    theme: oneOf(v.theme, ['light', 'dark', 'system'], d.theme),
    fontSize: int(v.fontSize, d.fontSize, 80, 150),
    showExamples: typeof v.showExamples === 'boolean' ? v.showExamples : d.showExamples,
  };
}

export const loadSettings = (): Settings => normalizeSettings(read(SETTINGS));
export const saveSettings = (s: Settings) => write(SETTINGS, s);

export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function loadDaily(now = new Date()): Daily {
  const v = read(DAILY) as Partial<Daily> | null;
  const date = today(now);
  return v && v.date === date ? { date, new: Number(v.new) || 0, review: Number(v.review) || 0 } : { date, new: 0, review: 0 };
}

export function countStudied(kind: 'new' | 'review', now = new Date()) {
  const daily = loadDaily(now);
  daily[kind]++;
  write(DAILY, daily);
}

export function exportData(now = new Date()): string {
  return JSON.stringify(
    { app: 'flashcards', version: 1, exportedAt: now.toISOString(), progress: loadProgress(), settings: loadSettings() },
    null,
    2,
  );
}

/**
 * Merges an export into this browser. When both sides know a card, the one reviewed
 * more recently wins, so importing an old backup never loses newer work.
 */
export function importData(text: string): number {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!isObject(data) || data.version !== 1 || !isObject(data.progress)) {
    throw new Error('That file is not a flashcards progress export.');
  }
  const incoming = validStates(data.progress);
  const merged = loadProgress();
  let changed = 0;
  const time = (s: CardState) => Date.parse(s.last_review ?? s.due);
  for (const [key, state] of Object.entries(incoming)) {
    if (!merged[key] || time(state) > time(merged[key])) {
      merged[key] = state;
      changed++;
    }
  }
  if (!write(PROGRESS, merged)) throw new Error('The browser refused to save the data.');
  if (isObject(data.settings)) saveSettings(normalizeSettings(data.settings));
  return changed;
}
