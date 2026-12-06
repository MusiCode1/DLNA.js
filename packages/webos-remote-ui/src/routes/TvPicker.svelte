<script lang="ts">
  import { remote } from '$lib/remote.svelte';
  import { t, tvLabel } from '$lib/texts';
  import { MANUAL_NAME } from '$lib/tv-list';
  import Icon from './Icon.svelte';

  let { onmanual }: { onmanual: () => void } = $props();
</script>

<nav aria-label={t.pickTv}>
  {#each remote.tvs as tv (tv.id)}
    <button type="button" aria-pressed={remote.selected?.id === tv.id} onclick={() => remote.select(tv)}>
      {tvLabel(tv.name)}
    </button>
  {/each}
  <button
    type="button"
    class="more"
    aria-pressed={remote.selected?.id === MANUAL_NAME}
    aria-label={t.manual}
    title={t.manual}
    onclick={onmanual}><Icon name="more" /></button
  >
</nav>

<style>
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  button {
    flex: 1;
    min-block-size: 2.9rem;
    padding: 0 0.4rem;
    border-radius: 0.9rem;
    background: var(--surface);
    line-height: 1.15;
  }

  button[aria-pressed='true'] {
    background: var(--accent);
    color: var(--accent-ink);
    font-weight: 600;
  }

  /* בטלפון כל מילה בשורה משלה, כדי ששמות כל המסכים ייראו אותו דבר. */
  @media (max-width: 30rem) {
    button {
      min-block-size: 3.25rem;
      word-spacing: 100vw;
    }
  }

  .more {
    flex: 0 0 2.9rem;
    display: grid;
    place-items: center;
    padding: 0;
  }
</style>
