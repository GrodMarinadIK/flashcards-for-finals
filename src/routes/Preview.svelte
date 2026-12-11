<script lang="ts">
  import Card from '../components/Card.svelte';
  import { allDecks, loadDeck } from '../lib/data';
  import { studyHash, type Route } from '../lib/router';
  import type { Manifest } from '../lib/schema';
  import { t } from '../lib/strings';

  let { manifest, route }: { manifest: Manifest; route: Route } = $props();

  const ref = $derived(route.parts.join('/'));
  const deck = $derived(allDecks(manifest).find((d) => d.ref === ref));
</script>

{#if !deck}
  <p>{t.unknownDecks(ref)}</p>
{:else}
  <h1>{deck.title}</h1>
  <p class="row">
    <a class="button" href="#/topics/{deck.subject.id}">← {t.back}</a>
    <a class="button primary" href={studyHash([ref], 'cram')}>{t.cram}</a>
  </p>
  {#await loadDeck(deck)}
    <p class="muted">{t.loading}</p>
  {:then built}
    <ul class="list">
      <!-- Vocab words have two cards; the forward one already shows everything. -->
      {#each built.cards.filter((c) => !c.key.endsWith('#rev')) as card (card.key)}
        <li class="preview">
          <div><Card {card} side="front" /></div>
          <hr />
          <div><Card {card} side="back" /></div>
        </li>
      {/each}
    </ul>
  {:catch}
    <p>{t.loadFailed}</p>
  {/await}
{/if}

<style>
  .preview {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 0.9rem;
    padding: 0.75rem 1rem;
    text-align: center;
    min-width: 0;
  }
  hr {
    border: 0;
    border-top: 1px dashed var(--border);
  }
</style>
