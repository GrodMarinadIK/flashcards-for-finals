# Flashcards for Finals

Physics (KaTeX formulas + SVG diagrams) and Kazakh vocabulary flashcards for finals prep.
Decks are plain JSON files; formulas are pre-rendered at build time. Static site on GitHub Pages.

**Live:** https://grodmarinadik.github.io/flashcards-for-finals/

## Using it
Pick a subject, tick one or more topics, then choose Learn, Review or Cram.
Progress is saved in your browser only. Export/import it in Settings if you switch devices.

## Adding decks
1. Put a JSON file in `content/<subject>/` (see `content/_examples/` for the format).
2. Run `npm run validate content/<subject>/<deck>.json`.
3. Commit and push to `main`. The site redeploys automatically.

More in `docs/CONTENT_GUIDE.md`.

## Development
```bash
npm install
npm run dev      # local server with live reload
npm run build    # production build
```

## Docs
- [Content guide](docs/CONTENT_GUIDE.md)
- [Design spec](docs/SPEC.md)