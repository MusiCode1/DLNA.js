<script lang="ts">
  import { clockText, music } from '$lib/music.svelte';
  import { t } from '$lib/texts';
  import Art from './Art.svelte';
  import Icon from './Icon.svelte';

  /** בזמן גרירה המיקום נקבע לפי האצבע, ולא לפי המסך. */
  let dragging = $state<number | null>(null);
  const player = $derived(music.player);
  const position = $derived(dragging ?? player.position);
  const last = $derived(player.entries.at(-1)?.key === player.current);

  async function seek() {
    if (dragging !== null) await music.command('seek', { seconds: dragging });
    dragging = null;
  }
</script>

{#if music.visible}
  <aside aria-label={t.nowPlaying}>
    {#if music.running}
      <div class="line" role="status">
        <span class="spinner"></span>
        <span class="text">{t.stage[player.stage]}</span>
        <button type="button" class="key" onclick={() => music.command('cancel')}>{t.cancel}</button>
      </div>
    {:else if music.failure}
      <div class="line" role="alert">
        <span class="text">{music.failure}</span>
        <button type="button" class="key" onclick={() => (music.dismissed = true)}>{t.close}</button>
      </div>
    {:else}
      <div class="line">
        <Art url={music.current?.art} icon="music" />
        <span class="text">
          <bdi>{music.current?.title}</bdi>
          {#if music.current?.artist}<small><bdi>{music.current.artist}</bdi></small>{/if}
        </span>
        <div class="buttons" dir="ltr">
          <button type="button" aria-label={t.previous} title={t.previous} onclick={() => music.command('previous')}><Icon name="previous" /></button>
          {#if player.phase === 'paused'}
            <button type="button" class="main" aria-label={t.play} title={t.play} onclick={() => music.command('resume')}><Icon name="play" /></button>
          {:else}
            <button type="button" class="main" aria-label={t.pause} title={t.pause} onclick={() => music.command('pause')}><Icon name="pause" /></button>
          {/if}
          <button type="button" aria-label={t.next} title={t.next} disabled={last} onclick={() => music.command('next')}><Icon name="next" /></button>
          <button type="button" aria-label={t.stop} title={t.stop} onclick={() => music.command('stop')}><Icon name="stop" /></button>
        </div>
      </div>
      {#if player.duration}
        <div class="time" dir="ltr">
          <small>{clockText(position)}</small>
          <input
            type="range"
            min="0"
            max={Math.floor(player.duration)}
            value={Math.floor(position)}
            aria-label={t.seek}
            aria-valuetext={clockText(position)}
            oninput={(event) => (dragging = event.currentTarget.valueAsNumber)}
            onchange={seek}
          />
          <small>{clockText(player.duration)}</small>
        </div>
      {/if}
    {/if}
  </aside>
{/if}

<style>
  aside {
    position: fixed;
    inset-block-end: 0;
    inset-inline: 0;
    z-index: 2;
    display: grid;
    gap: 0.25rem;
    inline-size: min(100%, 40rem);
    margin-inline: auto;
    padding: 0.75rem 1rem calc(0.75rem + env(safe-area-inset-bottom));
    border-radius: 1.25rem 1.25rem 0 0;
    background: var(--surface);
    box-shadow: 0 -0.25rem 1.25rem rgb(5 20 22 / 0.18);
  }

  .line {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-block-size: 3.25rem;
  }

  .text {
    flex: 1;
    display: grid;
    min-inline-size: 0;
    line-height: 1.3;
  }

  .line .text bdi {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  small {
    color: var(--soft);
    font-variant-numeric: tabular-nums;
    min-inline-size: 0;
  }

  .buttons {
    display: flex;
  }

  .buttons button {
    display: grid;
    place-items: center;
    inline-size: 2.75rem;
    block-size: 2.75rem;
    padding: 0;
    border-radius: 50%;
    background: transparent;
  }

  .buttons button:active:not(:disabled) {
    background: var(--key-down);
  }

  .buttons .main {
    background: var(--accent);
    color: var(--accent-ink);
  }

  .time {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  input {
    flex: 1;
    min-inline-size: 0;
    block-size: 2rem;
    accent-color: var(--accent);
  }

  .spinner {
    inline-size: 1.75rem;
    aspect-ratio: 1;
    border: 3px solid var(--line);
    border-block-start-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.9s linear infinite;
  }

  @keyframes spin {
    to {
      rotate: 360deg;
    }
  }

  @media (max-width: 26rem) {
    aside :global(.art) {
      display: none;
    }
  }
</style>
