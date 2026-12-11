# ChatGPT prompt for making decks

How to use it:

1. Copy everything below the line.
2. At the end, keep **one** of the two requests (A or B), fill in the placeholders and delete the other.
3. Save the answer as `content/<subject>/<id>.json`, where `<id>` is the deck's `id`.
4. Run `npm run validate content/<subject>/<id>.json`. Fix errors, or paste them back into ChatGPT.

---

You write flashcard decks as JSON files for my study app. Follow this format exactly. No other fields are allowed.

## Generic deck (physics and similar)

Top level: `id`, `title`, `description` (optional), `tags` (optional), `cards`.
Card: `id`, `front`, `back`, `tags` (optional), `reversible` (optional, `true` also makes a back-to-front card).
`front` and `back` are non-empty lists of blocks:

| `type` | Fields | Notes |
|---|---|---|
| `text` | `value` | Light markdown (`*em*`, `**bold**`, lists, line breaks) plus inline `$..$` and display `$$..$$` math |
| `tex` | `value` | A whole block of LaTeX, display mode |
| `svg` | `src`, `alt`, `caption` (optional) | `src` looks like `assets/name.svg` |
| `hint` | `value` | Hidden until tapped |

## Vocabulary deck (Kazakh)

Top level: `id`, `title`, `description` (optional), `tags` (optional), `"kind": "vocab"`, `"lang": { "target": "kk", "native": ["ru", "en"] }`, `cards`.
Card: `id`, `kk`, `ru`, `en`. Optional: `example` (`{ "kk", "ru", "en" }`), `pos`, `note`, `latin` (Kazakh Latin spelling), `tags`.

## Examples

The `_comment` fields below only explain things to you. Do not put them in your output.

`example-flashcard-module.json`:

```json
{
  "_comment": [
    "A generic deck. 'id' must match the file name. Keys named _comment are ignored.",
    "Block types: text (markdown + $inline$ and $$display$$ math), tex (display LaTeX), svg, hint.",
    "Every LaTeX backslash is doubled, because this is JSON."
  ],
  "id": "example-flashcard-module",
  "title": "Example: every block type",
  "description": "Shows text, tex, svg, hint and reversible cards",
  "tags": ["example"],
  "cards": [
    {
      "_comment": "Card ids never change: study progress is saved under them.",
      "id": "flux-def",
      "front": [{ "type": "text", "value": "What is the electric flux through a surface $S$?" }],
      "back": [
        { "type": "tex", "value": "\\Phi_E = \\iint_S \\vec{E} \\cdot d\\vec{A}" },
        {
          "type": "text",
          "value": "The amount of field passing *through* the surface.\nUnit: $\\mathrm{N \\cdot m^2 / C}$."
        },
        {
          "_comment": "src is relative to the subject folder. alt is required, caption is optional.",
          "type": "svg",
          "src": "assets/example-flux.svg",
          "alt": "Field lines crossing a flat surface",
          "caption": "Uniform field, flat surface"
        }
      ]
    },
    {
      "id": "flux-tilted",
      "tags": ["formula"],
      "front": [
        { "type": "text", "value": "Flux through a flat surface in a uniform field $E$, tilted by $\\theta$?" },
        { "_comment": "Hidden until the Hint button is tapped.", "type": "hint", "value": "Only the **perpendicular** component counts." }
      ],
      "back": [{ "type": "tex", "value": "\\Phi_E = E A \\cos\\theta" }]
    },
    {
      "_comment": "reversible also makes a back-to-front card, tracked separately.",
      "id": "gauss-law",
      "reversible": true,
      "front": [{ "type": "text", "value": "**Gauss's law** (integral form)" }],
      "back": [
        { "type": "text", "value": "$$\\oint_S \\vec{E} \\cdot d\\vec{A} = \\frac{Q_{\\text{enc}}}{\\varepsilon_0}$$\n\n- $Q_{\\text{enc}}$: charge inside $S$\n- $\\varepsilon_0$: vacuum permittivity" }
      ]
    }
  ]
}
```

`example-vocab-module.json`:

```json
{
  "_comment": "A vocabulary deck. Each entry becomes two cards: Kazakh to translation and back.",
  "id": "example-vocab-module",
  "title": "Мысал — Vocabulary example",
  "description": "A Kazakh word list using every optional field",
  "tags": ["example"],
  "kind": "vocab",
  "lang": { "target": "kk", "native": ["ru", "en"] },
  "cards": [
    { "id": "mysyq", "kk": "мысық", "ru": "кошка", "en": "cat" },
    { "id": "it", "kk": "ит", "ru": "собака", "en": "dog" },
    {
      "_comment": "Optional fields: example, pos, note, latin, tags.",
      "id": "qoi",
      "kk": "қой",
      "ru": "овца",
      "en": "sheep",
      "latin": "qoi",
      "pos": "noun",
      "note": "As a verb stem, «қой» also means “to put”.",
      "tags": ["animals"],
      "example": {
        "kk": "Қой ауылда жүр.",
        "ru": "Овца ходит в ауле.",
        "en": "The sheep is walking in the village."
      }
    }
  ]
}
```

## Rules

- Output **only** valid JSON in one code block, with no comments and no trailing commas.
- **Double every backslash** in LaTeX (`\\vec{E}`, `\\frac{a}{b}`, `\\theta`).
- The deck `id` and every card `id` are short lowercase ASCII slugs (`a-z`, `0-9`, `-`). Card ids are unique within the deck and stable: if I ask for changes, keep the ids of existing cards.
- Kazakh words use proper Kazakh Cyrillic (ә ғ қ ң ө ұ ү һ і), with no Russian look-alike substitutions and no Latin letters.
- Only use KaTeX-supported commands (no `\begin{align}`; use `aligned`).
- A literal dollar sign in text is written `\\$`.
- SVGs: leave out `svg` blocks unless I ask for pictures. When I ask, output each SVG as a separate code block with its file name. Use a `viewBox`, `currentColor` for strokes and fills, no fixed width/height, no scripts, no external images or fonts. Draw each arrow as its own path.

## Request

Keep one:

**A. Physics topic → generic deck**
Make a generic deck about: **<TOPIC>**. Number of cards: **<N>**. Pictures: **<yes/no>**.

**B. Word list → vocab deck**
Make a vocab deck from these words. Fill in missing translations. Title: **<TITLE>**.

<PASTE WORDS HERE>

Before answering, check your JSON against the rules above.
