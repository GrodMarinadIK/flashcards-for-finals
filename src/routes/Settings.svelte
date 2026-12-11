<script lang="ts">
  import { app, reloadSettings, updateSettings } from '../lib/state.svelte';
  import { exportData, importData, today, type Settings } from '../lib/storage';
  import { t } from '../lib/strings';

  let message = $state('');

  const number = (key: 'newPerDay' | 'reviewsPerDay') => (e: Event & { currentTarget: HTMLInputElement }) => {
    const input = e.currentTarget;
    if (input.value !== '') updateSettings({ [key]: Number(input.value) });
    input.value = String(app.settings[key]);
  };

  const choices = [
    { key: 'direction', label: t.direction, options: t.directions },
    { key: 'langs', label: t.langs, options: t.langOptions },
    { key: 'theme', label: t.theme, options: t.themes },
  ] as const;

  function download() {
    const url = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `flashcards-progress-${today()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function upload(e: Event & { currentTarget: HTMLInputElement }) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      message = t.imported(importData(await file.text()));
      reloadSettings();
    } catch (error) {
      message = (error as Error).message;
    }
    input.value = '';
  }
</script>

<h1>{t.settings}</h1>

<label class="tile">
  <span class="grow">{t.newPerDay}</span>
  <input type="number" min="0" max="9999" value={app.settings.newPerDay} onchange={number('newPerDay')} />
</label>
<label class="tile">
  <span class="grow">{t.reviewsPerDay}</span>
  <input type="number" min="0" max="9999" value={app.settings.reviewsPerDay} onchange={number('reviewsPerDay')} />
</label>
{#each choices as choice}
  <label class="tile">
    <span class="grow">{choice.label}</span>
    <select
      value={app.settings[choice.key]}
      onchange={(e) => updateSettings({ [choice.key]: e.currentTarget.value } as Partial<Settings>)}
    >
      {#each Object.entries(choice.options) as [value, label]}
        <option {value}>{label}</option>
      {/each}
    </select>
  </label>
{/each}
<label class="tile">
  <span class="grow">{t.fontSize}: {app.settings.fontSize}%</span>
  <input
    type="range"
    min="80"
    max="150"
    step="10"
    value={app.settings.fontSize}
    onchange={(e) => updateSettings({ fontSize: Number(e.currentTarget.value) })}
  />
</label>
<label class="tile">
  <span class="grow">{t.showExamples}</span>
  <input
    type="checkbox"
    checked={app.settings.showExamples}
    onchange={(e) => updateSettings({ showExamples: e.currentTarget.checked })}
  />
</label>

<h2>{t.data}</h2>
<p class="muted">{t.dataHint}</p>
<div class="row">
  <button type="button" onclick={download}>⬇️ {t.export}</button>
  <label class="button">
    ⬆️ {t.import}
    <input class="hidden" type="file" accept=".json,application/json" onchange={upload} />
  </label>
</div>
<p role="status">{message}</p>
<p><a href="#/editor">{t.editor}</a></p>

<style>
  .tile {
    margin-bottom: 0.5rem;
    flex-wrap: wrap;
  }
  input[type='number'] {
    width: 6rem;
  }
  select {
    max-width: 100%;
  }
  .hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }
  label.button:focus-within {
    outline: 2px solid var(--accent);
  }
</style>
