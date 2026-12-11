<script lang="ts">
  import { t } from '../lib/strings';

  let source = $state('Flux: $$\\Phi_E = \\iint_S \\vec{E} \\cdot d\\vec{A}$$');
  let wholeTex = $state(false);
  // KaTeX is only downloaded when this page is opened.
  let renderer = $state.raw<typeof import('../lib/render')>();
  let failed = $state(false);
  import('../lib/render').then((m) => (renderer = m)).catch(() => (failed = true));

  const result = $derived.by(() => {
    if (!renderer || !source.trim()) return { html: '', error: '' };
    try {
      return { html: wholeTex ? renderer.renderTex(source, true) : renderer.renderText(source), error: '' };
    } catch (e) {
      return { html: '', error: (e as Error).message };
    }
  });
</script>

<h1>{t.editor}</h1>
<p class="muted">{t.editorHint}</p>
<textarea rows="6" bind:value={source} spellcheck="false" aria-label={t.editor}></textarea>
<label class="row"><input type="checkbox" bind:checked={wholeTex} /> {t.editorTex}</label>

{#if failed}<p>{t.loadFailed}</p>{/if}
{#if result.error}
  <p class="notice" role="alert">{result.error}</p>
{:else}
  <div class="output block">{@html result.html}</div>
{/if}

<h2>{t.editorJson}</h2>
<textarea rows="3" readonly value={JSON.stringify(source)} aria-label={t.editorJson}></textarea>

<style>
  textarea {
    font-family: monospace;
  }
  .output {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 0.9rem;
    padding: 1rem;
    min-height: 4rem;
    margin-top: 0.75rem;
    text-align: center;
  }
</style>
