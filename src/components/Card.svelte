<script lang="ts">
  import type { Block as BlockData, BuiltCard } from '../lib/schema';
  import { speak, speech } from '../lib/speech.svelte';
  import { app } from '../lib/state.svelte';
  import { t } from '../lib/strings';
  import Block from './Block.svelte';

  let { card, side }: { card: BuiltCard; side: 'front' | 'back' } = $props();

  // Hide the translation language that is switched off, unless that would leave none.
  function visible(blocks: BlockData[]) {
    const { langs } = app.settings;
    if (langs === 'both' || !blocks.some((b) => b.lang === langs)) return blocks;
    return blocks.filter((b) => !b.lang || b.lang === langs);
  }

  const blocks = $derived(visible(card[side]));
  const spoken = $derived(side === 'front' ? card.speakFront : card.speakBack);
</script>

{#each blocks as block, i (`${card.key}/${side}/${i}`)}
  <Block {block} />
{/each}
{#if spoken && speech.available}
  <div><button type="button" onclick={() => speak(spoken)}>🔊 {t.speak}</button></div>
{/if}
