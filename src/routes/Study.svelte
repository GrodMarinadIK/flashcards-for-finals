<script lang="ts">
  import Card from '../components/Card.svelte';
  import { allDecks, loadCards, type DeckInfo } from '../lib/data';
  import { decksQuery, parseDecks, type Route } from '../lib/router';
  import { GRADES, grade, interval } from '../lib/scheduler';
  import type { BuiltCard, Manifest } from '../lib/schema';
  import { buildQueue, counts, requeue, type Mode } from '../lib/session';
  import { app } from '../lib/state.svelte';
  import { countStudied, loadDaily, loadProgress, saveCard } from '../lib/storage';
  import { t } from '../lib/strings';

  let { manifest, route }: { manifest: Manifest; route: Route } = $props();

  // The component is re-created whenever the URL changes, so these are read once.
  // svelte-ignore state_referenced_locally
  const refs = parseDecks(route.query);
  // svelte-ignore state_referenced_locally
  const asked = route.query.get('mode');
  const mode: Mode = asked === 'review' || asked === 'cram' ? asked : 'learn';
  // svelte-ignore state_referenced_locally
  const known = new Map(allDecks(manifest).map((d) => [d.ref, d]));
  const decks = refs.map((r) => known.get(r)).filter((d): d is DeckInfo => !!d);
  const unknown = refs.filter((r) => !known.has(r));

  const backLink = (() => {
    const subjects = new Set(decks.map((d) => d.subject.id));
    if (!decks.length) return '#/';
    const id = subjects.size === 1 ? decks[0].subject.id : '_mixed';
    return `#/topics/${id}?decks=${decksQuery(decks.map((d) => d.ref))}`;
  })();

  let cards = new Map<string, BuiltCard>();
  let status = $state<'loading' | 'failed' | 'ready'>('loading');
  let queue = $state.raw<string[]>([]);
  let total = $state(0);
  let finished = $state(0);
  let tally = $state([0, 0, 0, 0]);
  let flipped = $state(false);
  let turn = $state(0);
  let saveFailed = $state(false);
  let emptyReason = $state('');
  /** Cards already counted against today's limits. */
  const counted = new Set<string>();

  const key = $derived(queue[0]);
  const card = $derived(key ? cards.get(key) : undefined);
  const intervals = $derived.by(() => {
    if (!flipped || !key || mode === 'cram') return [];
    const state = loadProgress()[key];
    return GRADES.map((g) => interval(state, g));
  });

  async function start() {
    status = 'loading';
    try {
      cards = await loadCards(decks);
    } catch {
      status = 'failed';
      return;
    }
    const options = { progress: loadProgress(), settings: app.settings, daily: loadDaily() };
    queue = buildQueue(decks, mode, options);
    total = queue.length;
    if (!total) {
      const available = decks.reduce((n, d) => {
        const c = counts(d, options);
        return n + (mode === 'learn' ? c.new : mode === 'review' ? c.due : c.total);
      }, 0);
      emptyReason =
        mode === 'learn'
          ? available ? t.limitLearn : t.nothingLearn
          : mode === 'review'
            ? available ? t.limitReview : t.nothingReview
            : t.nothingCram;
    }
    status = 'ready';
  }
  start();

  function flip() {
    if (card) flipped = !flipped;
  }

  /** index: 0 Again, 1 Hard, 2 Good, 3 Easy */
  function answer(index: number) {
    if (!flipped || !key) return;
    const current = key;
    if (mode !== 'cram') {
      const state = loadProgress()[current];
      if (!counted.has(current)) {
        counted.add(current);
        countStudied(state ? 'review' : 'new');
      }
      saveFailed = !saveCard(current, grade(state, GRADES[index]));
    }
    tally[index]++;
    const rest = queue.slice(1);
    if (index === 0) {
      queue = requeue(rest, current);
    } else {
      queue = rest;
      finished++;
    }
    flipped = false;
    turn++;
    window.scrollTo(0, 0);
  }

  function onKey(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const onControl = e.target instanceof Element && !!e.target.closest('button, a, input, select, textarea');
    if ((e.key === ' ' || e.key === 'Enter') && !onControl) {
      e.preventDefault();
      flip();
    } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      answer(Number(e.key) - 1);
    }
  }

  function onTap(e: MouseEvent) {
    if ((e.target as Element).closest('button, a') || getSelection()?.toString()) return;
    flip();
  }

  // Swipe: left = Again, right = Good.
  let startPoint: { x: number; y: number } | undefined;
  let drag = $state(0);

  function scrollsSideways(target: EventTarget | null) {
    for (let el = target as Element | null; el && !el.classList.contains('card'); el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'auto') return true;
    }
    return false;
  }

  function onTouchStart(e: TouchEvent) {
    const touch = e.touches[0];
    startPoint = flipped && e.touches.length === 1 && !scrollsSideways(e.target)
      ? { x: touch.clientX, y: touch.clientY }
      : undefined;
  }

  function offset(e: TouchEvent) {
    const touch = e.changedTouches[0];
    const dx = touch.clientX - startPoint!.x;
    return Math.abs(dx) > 2 * Math.abs(touch.clientY - startPoint!.y) ? dx : 0;
  }

  function onTouchMove(e: TouchEvent) {
    if (startPoint) drag = offset(e);
  }

  function onTouchEnd(e: TouchEvent) {
    if (!startPoint) return;
    const dx = offset(e);
    startPoint = undefined;
    drag = 0;
    if (Math.abs(dx) > 80) answer(dx < 0 ? 0 : 2);
  }

  const studied = $derived(tally.reduce((a, b) => a + b, 0));
</script>

<svelte:window onkeydown={onKey} />

{#if unknown.length}<p class="notice">{t.unknownDecks(unknown.join(', '))}</p>{/if}
{#if saveFailed}<p class="notice" role="alert">{t.saveFailed}</p>{/if}

{#if status === 'loading'}
  <p class="muted">{t.loading}</p>
{:else if status === 'failed'}
  <p>{t.loadFailed}</p>
  <button type="button" onclick={start}>{t.retry}</button>
{:else if card}
  <div class="top">
    <progress max={total} value={finished} aria-label={t.progress}></progress>
    <span class="muted">{finished}/{total}</span>
    <a class="button" href={backLink}>{t.quit}</a>
  </div>

  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div
    class="card"
    class:again={drag < -80}
    class:good={drag > 80}
    style:transform={drag ? `translateX(${drag / 3}px)` : undefined}
    onclick={onTap}
    ontouchstart={onTouchStart}
    ontouchmove={onTouchMove}
    ontouchend={onTouchEnd}
    ontouchcancel={() => ((startPoint = undefined), (drag = 0))}
  >
    {#key turn}
      <div class="face">
        <Card {card} side="front" />
        {#if flipped}
          <hr />
          <Card {card} side="back" />
        {/if}
      </div>
    {/key}
  </div>

  <div class="controls">
    {#if flipped}
      <div class="grades">
        {#each t.grades as label, i}
          <button type="button" class="grade g{i}" onclick={() => answer(i)}>
            <strong>{label}</strong>
            <small>{intervals[i] ?? i + 1}</small>
          </button>
        {/each}
      </div>
    {:else}
      <button type="button" class="primary wide" onclick={flip}>{t.flip}</button>
    {/if}
  </div>
{:else}
  <div class="summary">
    {#if total}
      <h1>{t.done}</h1>
      <p>{t.reviewed(finished)}</p>
      <ul class="tally">
        {#each t.grades as label, i}
          <li class="g{i}"><strong>{tally[i]}</strong><br />{label}</li>
        {/each}
      </ul>
      {#if studied > finished}<p class="muted">{studied} answers</p>{/if}
    {:else}
      <p>{emptyReason || t.chooseDecks}</p>
    {/if}
    <p class="row center">
      <a class="button primary" href={backLink}>{t.chooseDecks}</a>
      {#if !total && mode !== 'cram' && decks.length}
        <a class="button" href="#/study?decks={decksQuery(decks.map((d) => d.ref))}&mode=cram">{t.cramInstead}</a>
      {/if}
      <a class="button" href="#/">{t.home}</a>
    </p>
  </div>
{/if}

<style>
  .top {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  progress {
    flex: 1;
    accent-color: var(--accent);
  }
  .card {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: safe center;
    margin: 0.75rem 0;
    padding: 1rem;
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: 1.25rem;
    text-align: center;
    font-size: 1.15rem;
    cursor: pointer;
    touch-action: pan-y;
    min-width: 0;
  }
  .card.again {
    border-color: var(--again);
  }
  .card.good {
    border-color: var(--good);
  }
  hr {
    border: 0;
    border-top: 1px solid var(--border);
    margin: 1rem 0;
  }
  /* Stays reachable under long answers. */
  .controls {
    position: sticky;
    bottom: 0;
    background: var(--bg);
    padding: 0.25rem 0;
  }
  .wide {
    width: 100%;
    min-height: 3.5rem;
  }
  .grades {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.4rem;
  }
  .grade {
    flex-direction: column;
    gap: 0;
    min-height: 3.5rem;
    padding: 0.35rem;
  }
  .g0 { color: var(--again); }
  .g1 { color: var(--hard); }
  .g2 { color: var(--good); }
  .g3 { color: var(--easy); }
  .summary {
    text-align: center;
    margin-top: 2rem;
  }
  .tally {
    display: flex;
    justify-content: center;
    gap: 1.5rem;
    list-style: none;
    padding: 0;
  }
  .center {
    justify-content: center;
  }
</style>
