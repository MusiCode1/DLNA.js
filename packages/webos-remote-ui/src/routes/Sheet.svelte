<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = { title: string; onclose: () => void; children: Snippet };
  let { title, onclose, children }: Props = $props();

  function open(node: HTMLDialogElement) {
    node.showModal();
  }

  function onclick(event: MouseEvent) {
    if (event.target === event.currentTarget) onclose();
  }
</script>

<!-- Escape סוגר דרך אירוע close של dialog; הלחיצה כאן היא רק על הרקע. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog {@attach open} aria-label={title} {onclose} {onclick}>
  <div>
    <h2>{title}</h2>
    {@render children()}
  </div>
</dialog>

<style>
  dialog {
    inline-size: min(100%, 28rem);
    max-inline-size: none;
    margin: auto auto 0;
    padding: 0;
    border: 0;
    border-radius: 1.5rem 1.5rem 0 0;
    background: var(--surface);
    color: inherit;
  }

  dialog::backdrop {
    background: rgb(5 20 22 / 0.55);
  }

  div {
    display: grid;
    gap: 0.75rem;
    padding: 1.25rem 1.25rem calc(1.25rem + env(safe-area-inset-bottom));
  }

  h2 {
    margin: 0;
    font-size: 1.2rem;
    font-weight: 600;
  }

  @media (min-width: 48rem) {
    dialog {
      margin: auto;
      border-radius: 1.5rem;
    }
  }
</style>
