# Writing decks

One deck is one JSON file: `content/<subject>/<deck>.json`. No code changes are needed.

## Steps

1. `npm run new-deck physics optics` creates a starter file (`kazakh` decks start as vocabulary lists; add `-- --vocab` to force that elsewhere).
2. Edit it.
3. `npm run validate content/physics/optics.json` checks that one file.
4. `npm run dev` shows it at `http://localhost:5173`. Errors appear in the terminal.
5. Commit and push to `main`.

A new subject is a new folder with a `subject.json`:

```json
{ "id": "chemistry", "title": { "en": "Chemistry" }, "icon": "🧫", "order": 3 }
```

## Rules

- The deck `id` equals the file name without `.json`.
- Card ids are lowercase ASCII (`a-z 0-9 - _`) and unique in the deck. **Never change one**: progress is saved under it.
- Double every LaTeX backslash: `\frac{a}{b}` is written `"\\frac{a}{b}"`.
- A literal dollar sign is `"\\$"`.

## Generic cards

Full example: [`content/_examples/example-flashcard-module.json`](../content/_examples/example-flashcard-module.json).

A card has `id`, `front`, `back`, and optionally `tags` and `reversible: true`. `front` and `back` are lists of blocks:

| `type` | Fields | Shows |
|---|---|---|
| `text` | `value` | Markdown (`*em*`, `**bold**`, lists, line breaks) with `$inline$` and `$$display$$` math |
| `tex` | `value` | One display formula |
| `svg` | `src`, `alt`, `caption` (optional) | A picture; `src` is relative to the subject folder |
| `hint` | `value` | Hidden behind a "Hint" button |

## Vocabulary cards

Full example: [`content/_examples/example-vocab-module.json`](../content/_examples/example-vocab-module.json).

Set `"kind": "vocab"` and `"lang": { "target": "kk", "native": ["ru", "en"] }`. Each card needs `id`, `kk` and one field per native language. Optional: `example` (`kk`, `ru`, `en`), `pos`, `note`, `latin`, `tags`.

Type Kazakh with a Kazakh keyboard. The build warns when a Latin letter hides among Cyrillic ones.

## SVG pictures

Put them in `content/<subject>/assets/`. Example: [`example-flux.svg`](../content/_examples/assets/example-flux.svg).

- Give a `viewBox`; no fixed size is needed.
- Draw with `currentColor` only, so pictures work in dark mode.
- No scripts, external images or fonts. They are removed at build time.
- An arrowhead (`marker-end`) appears only at the end of a path, so use one path per arrow.

## Editor support

`schema/deck.schema.json` describes both formats. In VS Code add to `.vscode/settings.json`:

```json
{ "json.schemas": [{ "fileMatch": ["content/*/*.json", "!content/*/subject.json"], "url": "./schema/deck.schema.json" }] }
```

The app also has a LaTeX editor page (Settings → LaTeX editor) for trying formulas.
