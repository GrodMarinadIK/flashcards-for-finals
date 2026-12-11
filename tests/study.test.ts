import { beforeEach, describe, expect, it } from 'vitest';
import { GRADES, grade, interval } from '../src/lib/scheduler';
import { buildQueue, counts, requeue, type Options, type SessionDeck } from '../src/lib/session';
import * as storage from '../src/lib/storage';

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
} as Storage;
beforeEach(() => store.clear());

const physics: SessionDeck = { ref: 'physics/flux', vocab: false, keys: ['a', 'b', 'c'] };
const words: SessionDeck = { ref: 'kazakh/animals', vocab: true, keys: ['it#fwd', 'it#rev', 'qoi#fwd', 'qoi#rev'] };
const now = new Date('2026-12-11T10:00:00');

const options = (settings = {}, progress: storage.Progress = {}): Options => ({
  progress,
  settings: { ...storage.DEFAULT_SETTINGS, ...settings },
  daily: { date: '2026-12-11', new: 0, review: 0 },
  now,
});

describe('session building', () => {
  it('learn mixes decks round-robin and puts reverse cards last', () => {
    expect(buildQueue([physics, words], 'learn', options())).toEqual([
      'physics/flux/a',
      'kazakh/animals/it#fwd',
      'physics/flux/b',
      'physics/flux/c',
      'kazakh/animals/qoi#fwd',
      'kazakh/animals/it#rev',
      'kazakh/animals/qoi#rev',
    ]);
  });

  it('respects the daily new-card limit', () => {
    const o = options({ newPerDay: 3 });
    expect(buildQueue([physics], 'learn', { ...o, daily: { ...o.daily, new: 2 } })).toHaveLength(1);
  });

  it('review takes only due cards', () => {
    const past = grade(undefined, GRADES[2], new Date('2026-01-01'));
    const future = grade(undefined, GRADES[3], now);
    const o = options({}, { 'physics/flux/a': past, 'physics/flux/b': future, 'physics/gone/z': past });
    expect(buildQueue([physics], 'review', o)).toEqual(['physics/flux/a']);
    expect(counts(physics, o)).toEqual({ new: 1, due: 1, total: 3 });
  });

  it('applies the vocabulary direction', () => {
    expect(buildQueue([words], 'cram', options({ direction: 'rev' })).every((k) => k.endsWith('#rev'))).toBe(true);
    expect(buildQueue([words], 'cram', options({ direction: 'mixed' }))).toHaveLength(2);
    expect(counts(words, options({ direction: 'mixed' })).total).toBe(2);
    expect(counts(words, options({ direction: 'both' })).total).toBe(4);
  });

  it('brings a failed card back later', () => {
    expect(requeue(['b', 'c', 'd', 'e', 'f'], 'a')).toEqual(['b', 'c', 'd', 'e', 'a', 'f']);
    expect(requeue([], 'a')).toEqual(['a']);
  });
});

describe('scheduling and storage', () => {
  it('schedules further out for better grades', () => {
    const due = GRADES.map((g) => Date.parse(grade(undefined, g, now).due));
    expect(due[0]).toBeLessThan(due[2]);
    expect(due[2]).toBeLessThan(due[3]);
    expect(interval(undefined, GRADES[0], now)).toMatch(/m$/);
  });

  it('survives a save, export and import round trip', () => {
    const state = grade(undefined, GRADES[2], now);
    storage.saveCard('physics/flux/a', state);
    const backup = storage.exportData(now);
    store.clear();
    expect(storage.importData(backup)).toBe(1);
    expect(storage.loadProgress()['physics/flux/a']).toEqual(state);
    // The stored form can be scheduled again.
    expect(grade(storage.loadProgress()['physics/flux/a'], GRADES[2], new Date(state.due)).reps).toBe(2);
  });

  it('does not let an old backup overwrite newer progress', () => {
    storage.saveCard('k', grade(undefined, GRADES[2], new Date('2026-01-01')));
    const old = storage.exportData();
    const newer = grade(undefined, GRADES[3], now);
    storage.saveCard('k', newer);
    expect(storage.importData(old)).toBe(0);
    expect(storage.loadProgress().k).toEqual(newer);
  });

  it('rejects other files and ignores broken entries', () => {
    expect(() => storage.importData('nope')).toThrow('JSON');
    expect(() => storage.importData('{"a":1}')).toThrow('export');
    expect(storage.importData('{"version":1,"progress":{"x":{"due":"?"}}}')).toBe(0);
  });

  it('resets daily counts on a new day', () => {
    storage.countStudied('new', now);
    expect(storage.loadDaily(now).new).toBe(1);
    expect(storage.loadDaily(new Date('2026-12-12T00:01:00')).new).toBe(0);
  });
});
