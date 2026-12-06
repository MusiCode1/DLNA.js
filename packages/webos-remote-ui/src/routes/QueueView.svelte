<script lang="ts">
  import { clockText, music } from '$lib/music.svelte';
  import { t } from '$lib/texts';
  import Icon from './Icon.svelte';

  const entries = $derived(music.player.entries);
</script>

{#if !entries.length}
  <p>{t.queueEmpty}</p>
{:else}
  <ol>
    {#each entries as entry, index (entry.key)}
      <li class:current={entry.key === music.player.current}>
        <button
          type="button"
          class="row"
          aria-current={entry.key === music.player.current ? 'true' : undefined}
          onclick={() => music.command('jump', { key: entry.key })}
        >
          <bdi>{entry.title}</bdi>
          {#if entry.duration}<small>{clockText(entry.duration)}</small>{/if}
        </button>
        <button type="button" class="tool" aria-label="{t.moveUp}: {entry.title}" title={t.moveUp} disabled={index === 0} onclick={() => music.command('move', { key: entry.key, to: index - 1 })}><Icon name="up" size={20} /></button>
        <button type="button" class="tool" aria-label="{t.moveDown}: {entry.title}" title={t.moveDown} disabled={index === entries.length - 1} onclick={() => music.command('move', { key: entry.key, to: index + 1 })}><Icon name="down" size={20} /></button>
        <button type="button" class="tool" aria-label="{t.remove}: {entry.title}" title={t.remove} onclick={() => music.command('remove', { key: entry.key })}><Icon name="close" size={18} /></button>
      </li>
    {/each}
  </ol>
  <button type="button" class="key" onclick={() => music.command('clear')}>{t.queueClear}</button>
{/if}

<style>
  p {
    margin: 2rem 0;
    color: var(--soft);
    text-align: center;
  }

  ol {
    margin: 0;
    padding: 0;
    border-radius: 1.25rem;
    background: var(--surface);
    list-style: none;
    overflow: hidden;
  }

  li {
    display: flex;
    align-items: center;
    padding-inline-end: 0.25rem;
  }

  li + li {
    border-block-start: 1px solid var(--line);
  }

  .current {
    background: var(--key-down);
    font-weight: 600;
  }

  .row {
    flex: 1;
    display: grid;
    min-inline-size: 0;
    min-block-size: 3.75rem;
    align-content: center;
    padding: 0.5rem 0.9rem;
    background: transparent;
    text-align: start;
    overflow-wrap: anywhere;
    line-height: 1.3;
  }

  .row:focus-visible,
  .tool:focus-visible {
    outline-offset: -3px;
  }

  small {
    color: var(--soft);
    font-weight: 400;
  }

  .tool {
    display: grid;
    place-items: center;
    inline-size: 2.75rem;
    block-size: 2.75rem;
    padding: 0;
    border-radius: 0.8rem;
    background: transparent;
    color: var(--soft);
  }

  .tool:active:not(:disabled) {
    background: var(--key);
  }
</style>
