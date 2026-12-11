# Decisions

Choices made where the spec (README.md) was silent, or where following it literally would not work.

## Differences from the spec

| Spec | What was done | Why |
|---|---|---|
| Node 20 in the workflow | Node 22 | The current Vite/Vitest toolchain needs 22.12+, and Node 20 is end-of-life. |
| `BASE_PATH: /<repo>/` | Same, but `/` for a `<user>.github.io` repo, overridable with a repository variable `BASE_PATH` | §8 asks for custom domains and user sites to work. |
| Scripts in §7 | Added `validate` | §10 asks for it. |
| Latest libraries | Zod 3 and TypeScript 6 | `zod-to-json-schema` produces empty schemas from Zod 4; `svelte-check` does not support TypeScript 7 yet. |

## Content

- A subject's `id` is its folder name without a leading `_` (`_examples` -> `examples`). A deck's `id` is its file name.
- Subjects with no decks are hidden, so `physics/` and `kazakh/` hold only `subject.json` for now.
- Unknown fields are errors, so typos such as `reversable` get noticed. `_comment` is allowed everywhere.
- Raw HTML in card text is shown as text. Images and non-http links in markdown are dropped.
- SVGs also lose `<style>`, animations, `<image>`, `<foreignObject>` and external links, not only scripts.
- A single LaTeX backslash that happens to be valid JSON (`\frac`, `\theta`) is reported as an error.
- A vocab card needs every language listed in `lang.native`.

## Study behaviour

- Card keys: `<subject>/<deck>/<id>`. Reversible cards add `<id>#rev`; vocab cards use `#fwd` (Kazakh first) and `#rev`.
- Direction "Both" (default) studies the two directions as separate cards. "Mixed" shows each word at most once per session, in a random direction.
- The direction setting applies to vocab decks only. `reversible` generic cards always have both sides.
- Learn takes cards in file order, round-robin across decks, with reverse directions after forward ones.
- The daily limits count a card once per session, however often it is repeated. Cram counts nothing.
- "Again" puts the card four places later, in every mode.
- After flipping, the question stays visible above the answer.
- Import merges: for each card the more recently reviewed state wins. Settings are taken from the file.

## App

- The Examples subject is shown until it is switched off in Settings. A shared link to an example deck still works.
- The service worker precaches every deck, so the app works offline. A new version waits for a tap on "Reload", so a session is never interrupted.
- Text-to-speech buttons appear only if the browser has a `kk` voice.
- `localStorage` is enough for now; each card state is about 200 bytes.
