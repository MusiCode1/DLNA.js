<script lang="ts">
  import { onMount } from 'svelte';
  import { music } from '$lib/music.svelte';
  import { remote } from '$lib/remote.svelte';
  import { t } from '$lib/texts';
  import { MANUAL_NAME } from '$lib/tv-list';
  import Icon from './Icon.svelte';
  import KeyboardSheet from './KeyboardSheet.svelte';
  import ManualSheet from './ManualSheet.svelte';
  import MediaBrowser from './MediaBrowser.svelte';
  import MessageSheet from './MessageSheet.svelte';
  import NowPlaying from './NowPlaying.svelte';
  import PowerOffSheet from './PowerOffSheet.svelte';
  import QueueView from './QueueView.svelte';
  import RemotePad from './RemotePad.svelte';
  import ScreenView from './ScreenView.svelte';
  import StatusCard from './StatusCard.svelte';
  import TvPicker from './TvPicker.svelte';

  let sheet = $state<'keyboard' | 'message' | 'manual' | 'off' | null>(null);
  let showScreen = $state(false);
  const connected = $derived(remote.phase === 'connected');
  const musicTv = $derived(remote.music && remote.selected && remote.selected.id !== MANUAL_NAME ? remote.selected.id : null);
  type Tab = 'remote' | 'music' | 'queue';
  const labels: Record<Tab, string> = { remote: t.tabRemote, music: t.tabMusic, queue: t.tabQueue };
  const order: Tab[] = ['remote', 'music', 'queue'];
  let chosen = $state<Tab>('remote');
  const noRemote = $derived(!!remote.selected?.dlnaOnly);
  const tab = $derived.by((): Tab => {
    if (!musicTv) return 'remote';
    return noRemote && chosen === 'remote' ? 'music' : chosen;
  });

  $effect(() => music.follow(musicTv));

  // המסך נדלק בשביל שיר, ולכן גם השלט יכול להתחבר.
  let lastStage = '';
  $effect(() => {
    const { stage } = music.player;
    if (stage === 'done' && lastStage === 'starting' && (remote.phase === 'off' || remote.phase === 'error')) void remote.start();
    lastStage = stage;
  });

  const close = () => (sheet = null);

  onMount(() => {
    void remote.loadList();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void remote.refreshList().catch(() => {});
    }, 15_000);
    return () => {
      clearInterval(timer);
      remote.stop();
    };
  });

  function onvisibilitychange() {
    if (document.visibilityState === 'visible') remote.resume();
  }
</script>

<svelte:document {onvisibilitychange} />

<main class:wide={tab === 'remote' && connected && showScreen} class:playing={music.visible}>
  <header>
    <h1>{t.title}</h1>
    <TvPicker onmanual={() => (sheet = 'manual')} />
    {#if musicTv}
      <div class="tabs" role="group" aria-label={t.tabs}>
        {#each order as id (id)}
          {#if id !== 'remote' || !noRemote}
            <button type="button" aria-pressed={tab === id} onclick={() => (chosen = id)}>
              {labels[id]}{id === 'queue' && music.player.entries.length ? ` (${music.player.entries.length})` : ''}
            </button>
          {/if}
        {/each}
      </div>
    {/if}
    {#if connected && tab === 'remote'}
      <div class="bar">
        <span class="status">{t.status.connected}</span>
        <button type="button" class="leave" onclick={() => remote.disconnect()}>{t.disconnect}</button>
        <button type="button" class="off" onclick={() => (sheet = 'off')}><Icon name="power" size={20} />{t.turnOff}</button>
      </div>
    {/if}
  </header>

  {#if tab === 'music'}
    <MediaBrowser />
  {:else if tab === 'queue'}
    <QueueView />
  {:else if connected}
    {#if showScreen}
      <div class="screen"><ScreenView /></div>
    {/if}
    <div class="controls">
      <RemotePad />
      <div class="tools">
        <button type="button" class="key" aria-pressed={showScreen} onclick={() => (showScreen = !showScreen)}>
          <Icon name="screen" />{t.screen}
        </button>
        <button type="button" class="key" onclick={() => (sheet = 'keyboard')}><Icon name="keyboard" />{t.keyboard}</button>
        <button type="button" class="key" onclick={() => (sheet = 'message')}><Icon name="message" />{t.message}</button>
      </div>
    </div>
  {:else}
    <StatusCard />
  {/if}
</main>

{#if sheet === 'keyboard' && connected}
  <KeyboardSheet onclose={close} />
{:else if sheet === 'message' && connected}
  <MessageSheet onclose={close} />
{:else if sheet === 'off' && connected}
  <PowerOffSheet onclose={close} />
{:else if sheet === 'manual'}
  <ManualSheet onclose={close} />
{/if}

{#if musicTv}<NowPlaying />{/if}

<div class="notice" class:raised={music.visible} role="status">
  {#if remote.notice}<p>{remote.notice}</p>{/if}
</div>

<style>
  main {
    display: grid;
    align-content: start;
    gap: 0.75rem;
    inline-size: min(100%, 27rem);
    min-block-size: 100dvh;
    margin-inline: auto;
    padding: 0.75rem 1rem calc(0.75rem + env(safe-area-inset-bottom));
  }

  main.playing {
    padding-block-end: calc(9.5rem + env(safe-area-inset-bottom));
  }

  .tabs {
    display: flex;
    gap: 0.25rem;
    padding: 0.25rem;
    border-radius: 1rem;
    background: var(--surface);
  }

  .tabs button {
    flex: 1;
    min-block-size: 2.75rem;
    border-radius: 0.8rem;
    background: transparent;
  }

  .tabs button[aria-pressed='true'] {
    background: var(--key-down);
    font-weight: 600;
  }

  h1 {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
  }

  header {
    display: grid;
    gap: 0.5rem;
  }

  .bar {
    display: flex;
    align-items: center;
  }

  .status {
    display: flex;
    margin-inline-end: auto;
    align-items: center;
    gap: 0.5rem;
    color: var(--soft);
  }

  .status::before {
    content: '';
    inline-size: 0.6rem;
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--accent);
  }

  .leave,
  .off {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-block-size: 2.75rem;
    padding: 0 0.9rem;
    border-radius: 0.9rem;
    background: transparent;
    font-weight: 600;
  }

  .leave {
    color: var(--ink);
  }

  .off {
    color: var(--danger);
  }

  .leave:active,
  .off:active {
    background: var(--key-down);
  }

  .wide {
    --dpad: 11.5rem;
  }

  .screen {
    position: sticky;
    inset-block-start: 0.5rem;
    z-index: 1;
    align-self: start;
  }

  .controls {
    display: grid;
    gap: 0.75rem;
  }

  .tools {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    inline-size: 100%;
    max-inline-size: 25rem;
    margin-inline: auto;
  }

  .tools .key {
    flex-direction: column;
    gap: 0.1rem;
    min-block-size: 3.75rem;
    padding-inline: 0.25rem;
    background: var(--surface);
    font-size: 0.85rem;
  }

  .tools .key[aria-pressed='true'] {
    background: var(--accent);
    color: var(--accent-ink);
  }

  .notice {
    position: fixed;
    inset-block-end: calc(1rem + env(safe-area-inset-bottom));
    inset-inline: 1rem;
    display: grid;
    justify-items: center;
    pointer-events: none;
  }

  .notice.raised {
    inset-block-end: calc(9rem + env(safe-area-inset-bottom));
  }

  .notice p {
    margin: 0;
    padding: 0.75rem 1.1rem;
    border-radius: 0.9rem;
    background: var(--ink);
    color: var(--bg);
  }

  @media (min-width: 60rem) {
    main {
      padding-block-start: 1.5rem;
    }

    main.wide {
      --dpad: 15.5rem;
      grid-template-columns: minmax(0, 1fr) 25rem;
      inline-size: min(100%, 76rem);
      gap: 1.25rem;
    }

    main.wide header {
      grid-column: 1 / -1;
    }
  }
</style>
