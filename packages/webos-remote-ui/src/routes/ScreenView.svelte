<script lang="ts">
  import { remote } from '$lib/remote.svelte';
  import { t } from '$lib/texts';

  const PAUSE = 700;
  let url = $state('');
  let failed = $state(false);

  function load(src: string) {
    return new Promise<void>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('image'));
      image.src = src;
    });
  }

  // תמונה אחרי תמונה, ולא לפי שעון: ברשת איטית הבקשות לא נערמות.
  $effect(() => {
    let alive = true;
    void (async () => {
      while (alive) {
        if (document.visibilityState === 'visible') {
          try {
            const next = await remote.screenshot();
            await load(next);
            if (!alive) return;
            url = next;
            failed = false;
          } catch {
            failed = true;
          }
        }
        await new Promise((resolve) => setTimeout(resolve, failed ? 3000 : PAUSE));
      }
    })();
    return () => {
      alive = false;
    };
  });
</script>

<figure>
  {#if url}
    <img src={url} alt={t.screenAlt} class:stale={failed} />
  {/if}
  {#if failed || !url}
    <figcaption>{failed ? t.screenFailed : t.screenLoading}</figcaption>
  {/if}
</figure>

<style>
  figure {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: 100%;
    aspect-ratio: 16 / 9;
    margin: 0;
    border-radius: 1rem;
    background: #05090a;
    overflow: hidden;
  }

  img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: contain;
  }

  .stale {
    opacity: 0.4;
  }

  figcaption {
    position: absolute;
    color: #e6f1f2;
  }
</style>
