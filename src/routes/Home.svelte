<script lang="ts">
  import { allDecks, loadDeck, plainText, type DeckInfo } from '../lib/data';
  import type { Manifest } from '../lib/schema';
  import { counts } from '../lib/session';
  import { app } from '../lib/state.svelte';
  import { loadDaily, loadProgress } from '../lib/storage';
  import { t } from '../lib/strings';

  let { manifest }: { manifest: Manifest } = $props();

  const options = { progress: loadProgress(), settings: app.settings, daily: loadDaily() };
  const decks = $derived(allDecks(manifest).filter((d) => app.settings.showExamples || d.subject.id !== 'examples'));
  const subjects = $derived(
    manifest.subjects
      .map((subject) => {
        const own = decks.filter((d) => d.subject.id === subject.id);
        return { subject, count: own.length, due: own.reduce((n, d) => n + counts(d, options).due, 0) };
      })
      .filter((s) => s.count > 0),
  );

  interface Hit {
    deck: DeckInfo;
    text?: string;
  }

  let query = $state('');
  let hits = $state.raw<Hit[]>([]);
  let searched = $state('');
  let latest = 0;

  async function search() {
    const run = ++latest;
    const q = query.trim().toLocaleLowerCase();
    if (!q) {
      hits = [];
      searched = '';
      return;
    }
    const found: Hit[] = [];
    const matches = (s: string) => s.toLocaleLowerCase().includes(q);
    const built = await Promise.all(decks.map((d) => loadDeck(d).catch(() => undefined)));
    decks.forEach((deck, i) => {
      if (matches([deck.title, deck.description, ...(deck.tags ?? [])].join(' '))) found.push({ deck });
      const seen = new Set<string>();
      for (const card of built[i]?.cards ?? []) {
        const text = plainText(card);
        const id = card.key.replace(/#.*/, '');
        if (!seen.has(id) && matches(text)) {
          seen.add(id);
          found.push({ deck, text });
        }
      }
    });
    if (run !== latest) return;
    hits = found.slice(0, 50);
    searched = q;
  }
</script>

<input type="search" placeholder={t.search} aria-label={t.search} bind:value={query} oninput={search} />

{#if query.trim()}
  <ul class="list results">
    {#each hits as hit}
      <li>
        <a class="tile" href="#/preview/{hit.deck.ref}">
          <span class="grow">
            <strong>{hit.deck.title}</strong>
            {#if hit.text}<br /><span class="muted">{hit.text.slice(0, 120)}</span>{/if}
          </span>
        </a>
      </li>
    {:else}
      {#if searched}<li class="muted">{t.noResults}</li>{/if}
    {/each}
  </ul>
{:else}
  <ul class="list results">
    {#each subjects as { subject, count, due } (subject.id)}
      <li>
        <a class="tile" href="#/topics/{subject.id}">
          <span class="icon" aria-hidden="true">{subject.icon}</span>
          <span class="grow">
            <strong>{subject.title.en}</strong><br />
            <span class="muted">{t.decks(count)}</span>
          </span>
          {#if due}<span class="badge">{due} {t.due}</span>{/if}
        </a>
      </li>
    {:else}
      <li class="muted">{t.noSubjects}</li>
    {/each}
    {#if subjects.length > 1}
      <li>
        <a class="tile" href="#/topics/_mixed">
          <span class="icon" aria-hidden="true">🔀</span>
          <span class="grow"><strong>{t.mixed}</strong><br /><span class="muted">{t.mixedHint}</span></span>
        </a>
      </li>
    {/if}
  </ul>
{/if}

<style>
  .results {
    margin-top: 1rem;
  }
  .icon {
    font-size: 2rem;
  }
</style>
