<script lang="ts">
  import { allDecks } from '../lib/data';
  import { decksQuery, parseDecks, studyHash, type Route } from '../lib/router';
  import type { Manifest } from '../lib/schema';
  import { counts, type Mode } from '../lib/session';
  import { app } from '../lib/state.svelte';
  import { loadDaily, loadProgress } from '../lib/storage';
  import { t } from '../lib/strings';

  let { manifest, route }: { manifest: Manifest; route: Route } = $props();

  const id = $derived(route.parts[0]);
  const mixed = $derived(id === '_mixed');
  const subject = $derived(manifest.subjects.find((s) => s.id === id));
  const decks = $derived(
    allDecks(manifest).filter((d) =>
      mixed ? app.settings.showExamples || d.subject.id !== 'examples' : d.subject.id === id,
    ),
  );

  const options = { progress: loadProgress(), settings: app.settings, daily: loadDaily() };

  // The selection is kept in the URL, so "back" from a session restores it.
  // svelte-ignore state_referenced_locally
  let selected = $state(parseDecks(route.query));
  let copied = $state(false);

  const chosen = $derived(decks.filter((d) => selected.includes(d.ref)).map((d) => d.ref));
  const everything = $derived(decks.length > 0 && chosen.length === decks.length);

  function remember() {
    copied = false;
    const query = chosen.length ? `?decks=${decksQuery(chosen)}` : '';
    history.replaceState(null, '', `#/topics/${id}${query}`);
  }

  function selectAll(on: boolean) {
    selected = on ? decks.map((d) => d.ref) : [];
    remember();
  }

  const start = (mode: Mode) => (location.hash = studyHash(chosen, mode));

  async function copyLink() {
    const url = location.href.split('#')[0] + studyHash(chosen, 'learn');
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      prompt(t.copyLink, url);
    }
  }
</script>

<h1>{mixed ? t.mixed : (subject?.title.en ?? id)}</h1>

{#if decks.length}
  <label class="tile">
    <input type="checkbox" checked={everything} onchange={(e) => selectAll(e.currentTarget.checked)} />
    <strong>{t.selectAll}</strong>
  </label>
  <ul class="list">
    {#each decks as deck (deck.ref)}
      {@const n = counts(deck, options)}
      <li class="tile">
        <label class="grow row-label">
          <input type="checkbox" value={deck.ref} bind:group={selected} onchange={remember} />
          <span class="grow">
            <strong>{deck.title}</strong>
            {#if mixed}<span class="muted"> · {deck.subject.title.en}</span>{/if}
            {#if deck.description}<br /><span class="muted">{deck.description}</span>{/if}
            <br />
            <span class="muted">{n.new} {t.new} · {n.due} {t.due} · {n.total} {t.total}</span>
          </span>
        </label>
        <a class="button" href="#/preview/{deck.ref}" aria-label="{t.preview}: {deck.title}" title={t.preview}>👁</a>
      </li>
    {/each}
  </ul>

  <div class="actions">
    {#if !chosen.length}<p class="muted">{t.pickDecks}</p>{/if}
    <div class="buttons">
      <button class="primary" disabled={!chosen.length} onclick={() => start('learn')}>{t.learn}</button>
      <button class="primary" disabled={!chosen.length} onclick={() => start('review')}>{t.review}</button>
      <button disabled={!chosen.length} onclick={() => start('cram')}>{t.cram}</button>
    </div>
    <div class="row">
      <button disabled={!chosen.length} onclick={copyLink}>🔗 {t.copyLink}</button>
      <span class="muted" role="status">{copied ? t.copied : ''}</span>
    </div>
    <p class="muted">{t.cramHint}</p>
  </div>
{:else}
  <p class="muted">{t.noDecks}</p>
{/if}

<style>
  label.tile {
    margin-bottom: 0.6rem;
    cursor: pointer;
  }
  .row-label {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    cursor: pointer;
  }
  .actions {
    margin-top: 1rem;
  }
  .buttons {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }
</style>
