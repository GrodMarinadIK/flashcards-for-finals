// Loads the generated JSON.
import type { BuiltCard, BuiltDeck, Manifest, ManifestDeck, ManifestSubject } from './schema';
import type { SessionDeck } from './session';

const base = `${import.meta.env.BASE_URL}data/`;

export interface DeckInfo extends ManifestDeck, SessionDeck {
  subject: ManifestSubject;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(base + path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

export const loadManifest = () => getJson<Manifest>('manifest.json');

export const allDecks = (manifest: Manifest): DeckInfo[] =>
  manifest.subjects.flatMap((subject) =>
    subject.decks.map((deck) => ({ ...deck, subject, ref: `${subject.id}/${deck.id}` })),
  );

const cache = new Map<string, Promise<BuiltDeck>>();

export function loadDeck(deck: DeckInfo): Promise<BuiltDeck> {
  const url = `${deck.ref}.json?v=${deck.hash}`;
  let promise = cache.get(url);
  if (!promise) {
    promise = getJson<BuiltDeck>(url);
    cache.set(url, promise);
    promise.catch(() => cache.delete(url));
  }
  return promise;
}

/** Cards of several decks, indexed by their full progress key. */
export async function loadCards(decks: DeckInfo[]): Promise<Map<string, BuiltCard>> {
  const built = await Promise.all(decks.map(loadDeck));
  return new Map(built.flatMap((d, i) => d.cards.map((c) => [`${decks[i].ref}/${c.key}`, c] as const)));
}

/** Card text without markup, for search. */
export function plainText(card: BuiltCard): string {
  const doc = new DOMParser().parseFromString(
    [...card.front, ...card.back].filter((b) => b.type !== 'svg' && b.type !== 'tex').map((b) => b.html).join(' '),
    'text/html',
  );
  doc.querySelectorAll('.katex').forEach((n) => n.remove());
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}
