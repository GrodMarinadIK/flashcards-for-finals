<script lang="ts">
  import { registerSW } from 'virtual:pwa-register';
  import { loadManifest } from './lib/data';
  import { parseHash } from './lib/router';
  import type { Manifest } from './lib/schema';
  import { applyAppearance } from './lib/state.svelte';
  import { t } from './lib/strings';
  import Editor from './routes/Editor.svelte';
  import Home from './routes/Home.svelte';
  import Preview from './routes/Preview.svelte';
  import Settings from './routes/Settings.svelte';
  import Study from './routes/Study.svelte';
  import Topics from './routes/Topics.svelte';

  let hash = $state(location.hash);
  const route = $derived(parseHash(hash));

  let manifest = $state.raw<Manifest>();
  let failed = $state(false);
  let needsRefresh = $state(false);
  const update = registerSW({ onNeedRefresh: () => (needsRefresh = true) });

  async function load() {
    failed = false;
    try {
      manifest = await loadManifest();
    } catch {
      failed = true;
    }
  }
  load();
  applyAppearance();

  function onHashChange() {
    hash = location.hash;
    window.scrollTo(0, 0);
  }
</script>

<svelte:window onhashchange={onHashChange} />

<header>
  <a href="#/" class="brand">{t.appName}</a>
  <a href="#/settings" class="button" aria-label={t.settings} title={t.settings}>⚙️</a>
</header>

{#if needsRefresh}
  <div class="notice row">
    <span>{t.update}</span>
    <button type="button" onclick={() => update(true)}>{t.reload}</button>
  </div>
{/if}

<main>
  {#if route.name === 'settings'}
    <Settings />
  {:else if route.name === 'editor'}
    <Editor />
  {:else if failed}
    <p>{t.loadFailed}</p>
    <button type="button" onclick={load}>{t.retry}</button>
  {:else if !manifest}
    <p class="muted">{t.loading}</p>
  {:else}
    {#key hash}
      {#if route.name === 'study'}
        <Study {manifest} {route} />
      {:else if route.name === 'topics'}
        <Topics {manifest} {route} />
      {:else if route.name === 'preview'}
        <Preview {manifest} {route} />
      {:else}
        <Home {manifest} />
      {/if}
    {/key}
  {/if}
</main>

<style>
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.6rem 0;
  }
  .brand {
    font-weight: 700;
    font-size: 1.15rem;
    text-decoration: none;
    color: inherit;
  }
</style>
