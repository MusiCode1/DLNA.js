<script lang="ts">
  import { imageUrl } from '$lib/music.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  let { url, icon }: { url?: string; icon: IconName } = $props();
  let broken = $state('');
</script>

<span class="art">
  {#if url && broken !== url}
    <img src={imageUrl(url)} alt="" loading="lazy" onerror={() => (broken = url)} />
  {:else}
    <Icon name={icon} />
  {/if}
</span>

<style>
  .art {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: 3rem;
    aspect-ratio: 1;
    border-radius: 0.6rem;
    background: var(--key-down);
    color: var(--soft);
    overflow: hidden;
  }

  img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }
</style>
