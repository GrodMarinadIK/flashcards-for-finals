// Zod schemas for the source files in content/, plus the types of the built JSON.
// The app imports only types from here, so Zod never reaches the browser bundle.
import { z } from 'zod';

const comment = z.union([z.string(), z.array(z.string())]).optional();
const nonEmpty = z.string().trim().min(1, 'must not be empty');
export const slug = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]*$/, 'must be a lowercase ASCII slug: a-z, 0-9, "-" or "_"');

const text = z.object({ _comment: comment, type: z.literal('text'), value: nonEmpty }).strict();
const tex = z.object({ _comment: comment, type: z.literal('tex'), value: nonEmpty }).strict();
const hint = z.object({ _comment: comment, type: z.literal('hint'), value: nonEmpty }).strict();
const svg = z
  .object({
    _comment: comment,
    type: z.literal('svg'),
    src: nonEmpty,
    alt: nonEmpty,
    caption: nonEmpty.optional(),
  })
  .strict();

export const blockSchema = z.discriminatedUnion('type', [text, tex, svg, hint]);
const face = z.array(blockSchema).min(1, 'needs at least one block');
const tags = z.array(nonEmpty).optional();

export const genericCardSchema = z
  .object({
    _comment: comment,
    id: slug,
    front: face,
    back: face,
    tags,
    reversible: z.boolean().optional(),
  })
  .strict();

export const genericDeckSchema = z
  .object({
    $schema: z.string().optional(),
    _comment: comment,
    id: slug,
    title: nonEmpty,
    description: z.string().optional(),
    tags,
    cards: z.array(genericCardSchema).min(1, 'a deck needs at least one card'),
  })
  .strict();

export const vocabCardSchema = z
  .object({
    _comment: comment,
    id: slug,
    kk: nonEmpty,
    ru: nonEmpty.optional(),
    en: nonEmpty.optional(),
    example: z
      .object({ _comment: comment, kk: nonEmpty, ru: nonEmpty.optional(), en: nonEmpty.optional() })
      .strict()
      .optional(),
    pos: nonEmpty.optional(),
    note: nonEmpty.optional(),
    latin: nonEmpty.optional(),
    tags,
  })
  .strict();

export const nativeLang = z.enum(['ru', 'en']);

export const vocabDeckSchema = z
  .object({
    $schema: z.string().optional(),
    _comment: comment,
    id: slug,
    title: nonEmpty,
    description: z.string().optional(),
    tags,
    kind: z.literal('vocab'),
    lang: z.object({ target: z.literal('kk'), native: z.array(nativeLang).min(1) }).strict(),
    cards: z.array(vocabCardSchema).min(1, 'a deck needs at least one card'),
  })
  .strict();

export const deckSchema = z.union([vocabDeckSchema, genericDeckSchema]);

export const subjectSchema = z
  .object({
    _comment: comment,
    id: slug,
    title: z.object({ en: nonEmpty, kk: nonEmpty.optional(), ru: nonEmpty.optional() }).strict(),
    icon: z.string().optional(),
    order: z.number().optional(),
  })
  .strict();

export type SourceBlock = z.infer<typeof blockSchema>;
export type GenericDeck = z.infer<typeof genericDeckSchema>;
export type VocabDeck = z.infer<typeof vocabDeckSchema>;
export type Subject = z.infer<typeof subjectSchema>;
export type NativeLang = z.infer<typeof nativeLang>;

// ---- Built output (public/data) ----

export interface Block {
  type: 'text' | 'tex' | 'svg' | 'hint';
  html: string;
  alt?: string;
  caption?: string;
  /** Set on vocab translations so Settings can filter them. */
  lang?: NativeLang;
}

export interface BuiltCard {
  /** Card id plus "#fwd" / "#rev" where it applies. Progress is keyed by this. */
  key: string;
  front: Block[];
  back: Block[];
  /** Kazakh text on that face, for text-to-speech. */
  speakFront?: string;
  speakBack?: string;
}

export interface BuiltDeck {
  id: string;
  title: string;
  cards: BuiltCard[];
}

export interface ManifestDeck {
  id: string;
  title: string;
  description?: string;
  tags?: string[];
  vocab: boolean;
  keys: string[];
  hash: string;
}

export interface ManifestSubject {
  id: string;
  title: Subject['title'];
  icon?: string;
  order: number;
  decks: ManifestDeck[];
}

export interface Manifest {
  subjects: ManifestSubject[];
}
