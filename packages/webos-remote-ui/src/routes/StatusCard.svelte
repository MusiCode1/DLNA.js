<script lang="ts">
  import { remote } from '$lib/remote.svelte';
  import { t } from '$lib/texts';
  import Icon from './Icon.svelte';

  const busy = $derived(['checking', 'connecting', 'waking'].includes(remote.phase));
  const stopped = $derived(remote.phase === 'off' || remote.phase === 'error');
  /** אפשר להדליק גם תוך כדי החיפוש, בלי לחכות לסופו. */
  const canWake = $derived(stopped || remote.phase === 'checking' || remote.phase === 'connecting');
  const hint = $derived(
    { waking: t.wakingHint, prompt: t.promptHint, error: remote.errorText }[remote.phase as string] ?? ''
  );
</script>

<section class="card" aria-live="polite">
  {#if remote.phase === 'idle'}
    {#if remote.listFailed}
      <h2>{t.listFailed}</h2>
      <button type="button" class="key primary" onclick={() => remote.loadList()}>{t.retry}</button>
    {:else}
      <h2>{t.pickTvFirst}</h2>
    {/if}
  {:else}
    {#if busy}<span class="spinner"></span>{/if}
    <h2>{t.status[remote.phase]}</h2>
    {#if hint}<p>{hint}</p>{/if}
    {#if canWake}
      <button type="button" class="key primary wake" onclick={() => remote.wake()}>
        <Icon name="power" size={28} />{t.turnOn}
      </button>
    {/if}
    {#if stopped}
      <button type="button" class="key" onclick={() => remote.start()}>{t.retry}</button>
    {/if}
  {/if}
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: center;
    gap: 0.75rem;
    inline-size: 100%;
    max-inline-size: 25rem;
    min-block-size: 20rem;
    margin-inline: auto;
    padding: 1.5rem;
    border-radius: 1.75rem;
    background: var(--surface);
    text-align: center;
  }

  h2,
  p {
    margin: 0;
    text-wrap: balance;
  }

  h2 {
    font-size: 1.35rem;
    font-weight: 600;
  }

  p {
    color: var(--soft);
  }

  .wake {
    min-block-size: 4.5rem;
    margin-block-start: 0.75rem;
    font-size: 1.2rem;
  }

  .spinner {
    align-self: center;
    inline-size: 2.75rem;
    aspect-ratio: 1;
    border: 4px solid var(--line);
    border-block-start-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.9s linear infinite;
  }

  @keyframes spin {
    to {
      rotate: 360deg;
    }
  }
</style>
