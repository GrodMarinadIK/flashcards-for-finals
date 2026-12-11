# Flashcards — Physics | Kazakh

A static flashcard app for learning **physics** (LaTeX formulas + SVG visualizations) and **Kazakh vocabulary** (word ↔ translation). Content lives in plain JSON files, gets built into a static site, and is hosted on **GitHub Pages** so friends can use it from a link.

> **For Claude Code:** this README is the spec. Build the project exactly as described below, milestone by milestone. When a decision isn't covered here, choose the simplest option that works on GitHub Pages (static hosting only, no backend), and write the decision down in `docs/DECISIONS.md`.
>
> **Scope: you build the infrastructure, not the content.** The owner writes the real decks separately (with ChatGPT). Your job is the app, the build pipeline, the deployment, and the **examples and docs that define the deck format**:
> - `content/_examples/example-flashcard-module.json`: a generic deck that uses every block type (text with inline math, `tex`, `svg`, `hint`, `reversible`) with comments in `_comment` fields
> - `content/_examples/example-vocab-module.json`: a Kazakh vocab deck that uses every optional field
> - `content/_examples/assets/example-flux.svg`: one example SVG that follows the SVG rules
> - `schema/deck.schema.json`: a **JSON Schema** generated from the Zod schemas (`zod-to-json-schema`) so any deck can be checked against it in an editor or by hand
> - `docs/CONTENT_GUIDE.md`: how to write decks, for a human
> - `docs/CHATGPT_PROMPT.md`: a ready-to-paste prompt that makes ChatGPT output valid decks (see §11)
>
> Do **not** write real physics or Kazakh decks beyond these examples. The app must build and work with *only* the examples present, and they show up under a subject called "Examples" that can be hidden in Settings.

---

## 1. Goals

- Flashcards with three kinds of content: **KaTeX math**, **SVG pictures**, and **Kazakh text** (Cyrillic: ә ғ қ ң ө ұ ү һ і).
- Content is split into **subjects** (`physics`, `kazakh`, and more later) → **decks/topics** (one JSON file each).
- On the start screen the user picks a subject, then **ticks one or more topics**, then picks **Learn** (new cards) or **Review** (cards that are due). Cards from all the ticked topics get mixed into one session.
- Spaced repetition so you can rehearse what you've learned. Progress is saved per browser.
- Free hosting on GitHub Pages, deployed automatically on every push to `main`.
- Adding a new deck should only take a new JSON file (plus SVGs if needed). No code changes.

## Non-goals (for now)

- No accounts and no backend. Progress stays in each user's browser, with export/import.
- No in-app card editor (maybe later, see Milestone 6).

---

## 2. Tech stack

| Concern | Choice | Why |
|---|---|---|
| Build tool | **Vite** | Fast, simple static output, easy `base` path for GitHub Pages |
| UI | **Svelte 5 + TypeScript** | Small bundle, little boilerplate |
| Math | **KaTeX**, **pre-rendered at build time** (see §4) | No math JS shipped to the client; cards render instantly |
| SVG | Optimized with **SVGO** at build time, inlined into the card JSON | One request per deck, and the SVG can follow the theme |
| Validation | **Zod** schemas, checked at build time | A broken deck fails the build instead of breaking the site |
| Scheduling | **FSRS** via `ts-fsrs` (fallback: simple SM-2) | Modern spaced repetition |
| Storage | `localStorage` (use IndexedDB via `idb-keyval` if it grows) | No backend |
| Routing | Hash routing (`#/study?...`) | GitHub Pages has no server-side rewrites |
| Fonts | **Noto Sans** (covers Kazakh Cyrillic) + KaTeX fonts, self-hosted | Every Kazakh letter renders the same on every device |
| Deploy | GitHub Actions → GitHub Pages | Builds automatically on push |

---

## 3. Repository layout

```
.
├── content/                      # ← the only folder you edit to add cards
│   ├── physics/
│   │   ├── subject.json
│   │   ├── electromagnetism-flux.json
│   │   ├── kinematics.json
│   │   └── assets/
│   │       ├── flux-uniform-field.svg
│   │       └── flux-tilted-surface.svg
│   └── kazakh/
│       ├── subject.json
│       ├── animals.json
│       └── verbs-basic.json
├── scripts/
│   ├── build-content.ts          # validate + pre-render KaTeX + inline SVG → public/data/
│   └── new-deck.ts               # `npm run new-deck physics optics` scaffolds a deck file
├── src/
│   ├── lib/
│   │   ├── schema.ts             # Zod schemas (shared by the script and the app)
│   │   ├── scheduler.ts          # FSRS wrapper
│   │   ├── storage.ts            # progress persistence, export/import
│   │   └── session.ts            # builds a study queue from the selected decks
│   ├── routes/
│   │   ├── Home.svelte           # subject picker
│   │   ├── Topics.svelte         # multi-select topics + Learn/Review buttons
│   │   ├── Study.svelte          # the flashcard session
│   │   └── Settings.svelte       # direction, daily limits, theme, export/import
│   ├── components/
│   │   ├── Card.svelte
│   │   └── Block.svelte          # renders one content block (text / tex / svg)
│   ├── App.svelte
│   └── main.ts
├── public/
│   └── data/                     # GENERATED by build-content.ts (git-ignored)
├── docs/DECISIONS.md
├── .github/workflows/deploy.yml
├── vite.config.ts
└── package.json
```

---

## 4. Math and SVG rendering: build time, not runtime

**Decision:** pre-render everything in `scripts/build-content.ts`. This runs before `vite build` and before `vite dev`, and it re-runs on file changes in dev.

For every deck file the script will:

1. Parse and **validate** it with Zod. Bad JSON, duplicate card IDs, missing SVG files or **KaTeX parse errors** make the build fail with the file name, the card ID and the error message.
2. **Pre-render math** with `katex.renderToString(..., { throwOnError: true, output: "html" })`:
   - inline `$...$` and display `$$...$$` inside any text field,
   - `tex` blocks (always rendered in display mode).
3. **Inline SVGs**: read the file from `assets/`, run SVGO (keep `viewBox`, remove fixed `width`/`height`, keep `currentColor`), and embed it as a string.
4. Write the result to `public/data/<subject>/<deck>.json`, where every block is already HTML.
5. Write `public/data/manifest.json` with subjects, decks, card counts and a content hash per deck (used for cache busting).

At runtime the client only loads `katex.min.css` and the fonts. There is **no KaTeX JS** on the client.

**Why not runtime + cache?** Pre-rendering is faster on phones, typos get caught before deploying, and the client stays simpler. KaTeX output is deterministic, so you lose nothing. *(Optional for Milestone 6: lazy-load KaTeX JS only inside the deck preview/editor page.)*

**Security:** the rendered HTML and SVG get inserted with `{@html}`. The content comes from this repo, so it's trusted. Still, the build script must strip `<script>`, `on*=` attributes and `javascript:` URLs from SVGs, because friends might send PRs.

---

## 5. Content format

### 5.1 `subject.json`

```json
{
  "id": "physics",
  "title": { "en": "Physics", "kk": "Физика", "ru": "Физика" },
  "icon": "⚛️",
  "order": 1
}
```

### 5.2 Deck file: generic cards (physics, or anything else)

```json
{
  "id": "electromagnetism-flux",
  "title": "Electric & Magnetic Flux",
  "description": "Definition of flux, Gauss's law, flux through tilted surfaces",
  "tags": ["electromagnetism", "semester-1"],
  "cards": [
    {
      "id": "flux-def",
      "front": [
        { "type": "text", "value": "What is the electric flux through a surface $S$?" }
      ],
      "back": [
        { "type": "tex", "value": "\\Phi_E = \\iint_S \\vec{E} \\cdot d\\vec{A}" },
        { "type": "text", "value": "The amount of field passing *through* the surface. Unit: $\\mathrm{N \\cdot m^2 / C}$." },
        { "type": "svg", "src": "assets/flux-uniform-field.svg", "alt": "Uniform field lines crossing a flat surface", "caption": "Uniform field, flat surface" }
      ]
    },
    {
      "id": "flux-tilted",
      "front": [
        { "type": "svg", "src": "assets/flux-tilted-surface.svg", "alt": "Surface tilted at angle θ to the field" },
        { "type": "text", "value": "Flux through this surface in a uniform field $E$?" }
      ],
      "back": [
        { "type": "tex", "value": "\\Phi_E = E A \\cos\\theta" }
      ]
    }
  ]
}
```

**Block types**

| `type` | Fields | Notes |
|---|---|---|
| `text` | `value` | Light markdown (`*em*`, `**bold**`, lists, line breaks) plus inline `$..$` and display `$$..$$` math |
| `tex` | `value` | A whole block of LaTeX, display mode. Backslashes need escaping in JSON (`\\frac`) |
| `svg` | `src`, `alt`, `caption?` | Path relative to the subject folder. Draw with `stroke="currentColor"` / `fill="currentColor"` so it works in dark mode |
| `hint` | `value` | Hidden until the user taps "Hint" |

Card fields: `id` (unique within the deck, **never change it**, because progress is keyed by it), `front`, `back`, optional `tags`, optional `reversible: true` (also make a back→front card).

### 5.3 Deck file: vocabulary cards (Kazakh)

A shorter format for word lists. The build script expands each entry into generic cards.

```json
{
  "id": "animals",
  "title": "Жануарлар — Animals",
  "kind": "vocab",
  "lang": { "target": "kk", "native": ["ru", "en"] },
  "cards": [
    { "id": "mysyq", "kk": "мысық", "ru": "кошка", "en": "cat" },
    { "id": "it",    "kk": "ит",    "ru": "собака", "en": "dog" },
    { "id": "qoi",   "kk": "қой",   "ru": "овца",  "en": "sheep",
      "example": { "kk": "Қой ауылда жүр.", "ru": "Овца ходит в ауле." },
      "pos": "noun" }
  ]
}
```

- Every vocab entry produces **two directions**: `kk → translation` and `translation → kk`. Progress is tracked separately for each, using IDs like `animals/mysyq#fwd` and `#rev`.
- In Settings the user picks the direction (kk→ru, ru→kk, both, mixed) and the translation language(s) to show (ru, en, both).
- Optional fields: `example`, `pos`, `note`, `latin` (Kazakh Latin spelling, shown small under the word).
- Everything is UTF-8. Add a build check that warns if a `kk` field contains Latin letters that look like Cyrillic ones (e.g. Latin `a`, `o`, `e` mixed in). This is a common copy-paste bug.

---

## 6. App behavior

### 6.1 Screens

1. **Home**: shows the subjects (Physics | Kazakh | …) with a count of due cards on each.
2. **Topics**: checkboxes for all decks in the subject, plus "Select all". Each row shows `new / due / total`. Below are the buttons **Learn new**, **Review due** and **Cram** (all selected cards, no scheduling changes).
   - It's also possible to mix subjects: a "Mixed" view on Home lists decks from all subjects.
3. **Study**: one card at a time.
   - Tap/Space flips the card.
   - After flipping, the user grades it: **Again / Hard / Good / Easy** (keys `1`–`4`, or swipe on mobile: left = Again, right = Good).
   - There's a progress bar and the session ends with a summary.
4. **Settings**: new cards per day (default 20), max reviews per day (default 200), card direction for vocab, translation languages, theme (light/dark/system), font size, and export/import progress (`.json` file).

### 6.2 Session building (`session.ts`)

- Input: the selected deck IDs plus the mode.
- **Learn**: unseen cards from the selected decks, interleaved round-robin across decks, up to the daily new-card limit.
- **Review**: cards with `due <= now`, shuffled, up to the review limit.
- **Cram**: all cards in the selected decks, shuffled. Doesn't touch the scheduler.
- If the user grades a card "Again", it comes back later in the same session.

### 6.3 Shareable links

The selection lives in the URL, so a friend can be sent the exact same set:

```
https://<user>.github.io/<repo>/#/study?decks=physics/electromagnetism-flux,kazakh/animals&mode=learn
```

### 6.4 Progress storage

- Key: `fc:v1:progress` → `{ [cardKey]: FSRSCardState }`, where `cardKey = "<subject>/<deck>/<cardId>[#fwd|#rev]"`.
- If a card is removed from content, keep its orphaned state and ignore it (don't delete it, in case it comes back).
- Export/import is a plain JSON download/upload.

### 6.5 Look and feel

- Mobile-first, since friends will mostly open it on phones. Big tap targets, and the card fills most of the screen.
- Dark mode. SVGs use `currentColor`, so they flip automatically.
- KaTeX display math that's too wide scrolls horizontally inside the card instead of overflowing.
- UI language: English (keep strings in one file so kk/ru can be added later).

---

## 7. Scripts

```jsonc
// package.json scripts
{
  "content": "tsx scripts/build-content.ts",
  "content:watch": "tsx scripts/build-content.ts --watch",
  "dev": "npm run content && concurrently \"npm:content:watch\" \"vite\"",
  "build": "npm run content && vite build",
  "preview": "vite preview",
  "new-deck": "tsx scripts/new-deck.ts",
  "check": "svelte-check && tsc --noEmit && vitest run"
}
```

---

## 8. Deployment to GitHub Pages

`vite.config.ts` must set `base: "/<repo-name>/"`. Read it from an env var so it also works with a custom domain or a `<user>.github.io` repo.

`.github/workflows/deploy.yml`:

```yaml
name: Deploy
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npm run check
      - run: npm run build
        env:
          BASE_PATH: /${{ github.event.repository.name }}/
      - uses: actions/upload-pages-artifact@v3
        with: { path: dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

One-time setup on GitHub: **Settings → Pages → Source: GitHub Actions**.

---

## 9. Milestones (build in this order)

1. **Skeleton**: Vite + Svelte + TS, hash router, the empty screens, and the deploy workflow working with a "Hello" page on Pages.
2. **Content pipeline**: Zod schema, `build-content.ts` with validation, KaTeX pre-render, SVG inlining/sanitizing, and the manifest. Also make the example files, `schema/deck.schema.json`, `docs/CONTENT_GUIDE.md` and `docs/CHATGPT_PROMPT.md` (see the Scope note at the top and §11). Base the examples on §5.
3. **Study loop**: the Topics multi-select, session building, card flip, grading and Cram mode (no persistence yet).
4. **Spaced repetition + storage**: FSRS, daily limits, due counts, export/import.
5. **Polish**: dark mode, swipe gestures, keyboard shortcuts, shareable URLs, and a **PWA** (offline cache via `vite-plugin-pwa`, so it works on a phone without internet).
6. **Nice to have**: a deck preview page (see all cards in a deck), a live editor page that lazy-loads KaTeX to test formulas, text-to-speech for Kazakh words if the browser has a `kk-KZ` voice, and a search box.

### Acceptance checklist

- [ ] `npm run build` fails with a clear message on bad LaTeX, a missing SVG, or a duplicate card ID.
- [ ] Adding `content/physics/optics.json` makes a new topic appear after the next deploy, with no code changes.
- [ ] Selecting 2+ topics mixes their cards in one session.
- [ ] Kazakh letters ә ғ қ ң ө ұ ү һ і render correctly on Android, iOS and desktop.
- [ ] The SVGs are readable in both light and dark mode.
- [ ] Progress survives a page reload and can be exported/imported.
- [ ] A shared `#/study?decks=...` link opens the same selection on another device.
- [ ] Lighthouse mobile performance ≥ 90.

---

## 10. Adding content (for me and friends)

1. `npm run new-deck kazakh food` creates `content/kazakh/food.json` from a template.
2. Fill in the cards. For physics pictures, drop SVGs into `content/physics/assets/` and use `currentColor`.
3. `npm run dev` shows the deck live at `localhost:5173`, and errors appear in the terminal.
4. Commit and push to `main`. It's live in about a minute.

**LaTeX in JSON:** escape every backslash, so `\frac{a}{b}` becomes `"\\frac{a}{b}"`.

Also add `npm run validate <file>`. It checks one deck file, without building the whole site, and prints friendly errors (file, card ID, what's wrong, how to fix it). That's the step to run after pasting ChatGPT output.

---

## 11. Making decks with ChatGPT (`docs/CHATGPT_PROMPT.md`)

Claude Code writes this file. It's a prompt the owner pastes into ChatGPT, followed by the topic or a word list. It must contain:

1. The full deck format (copy it from §5) and the contents of both example files.
2. These rules for ChatGPT:
   - Output **only** valid JSON in one code block, with no comments and no trailing commas.
   - **Double every backslash** in LaTeX (`\\vec{E}`).
   - Card `id`s are short lowercase ASCII slugs, unique within the deck, and stable.
   - Kazakh words use proper Kazakh Cyrillic (ә ғ қ ң ө ұ ү һ і), with no Russian look-alike substitutions and no Latin letters.
   - Only use KaTeX-supported commands (no `\begin{align}`; use `aligned`).
   - SVGs: either leave out `svg` blocks, or, when asked, output each SVG as a separate code block with its file name. Use a `viewBox`, `currentColor` for strokes and fills, no fixed width/height, no scripts, no external images or fonts.
3. Two variants: **"Physics topic → generic deck"** (with a placeholder for the topic and the number of cards) and **"Word list → vocab deck"** (with a placeholder for the pasted words).
4. A final line telling ChatGPT to check its JSON against the rules before answering.

Workflow: paste the prompt into ChatGPT and get the JSON. Save it as `content/<subject>/<deck>.json`, then run `npm run validate`. Fix any errors (or paste them back into ChatGPT), then push.
