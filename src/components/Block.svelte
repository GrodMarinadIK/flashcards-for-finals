<script lang="ts">
  import type { Block } from '../lib/schema';
  import { t } from '../lib/strings';

  let { block }: { block: Block } = $props();
  let shown = $state(false);
</script>

<!-- The HTML comes from this repo's content/ and was sanitized at build time. -->
<div class="block">
  {#if block.type === 'svg'}
    <figure>
      <div role="img" aria-label={block.alt}>{@html block.html}</div>
      {#if block.caption}<figcaption>{@html block.caption}</figcaption>{/if}
    </figure>
  {:else if block.type === 'hint' && !shown}
    <button type="button" onclick={() => (shown = true)}>💡 {t.hint}</button>
  {:else}
    {@html block.html}
  {/if}
</div>
