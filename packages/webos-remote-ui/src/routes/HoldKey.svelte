<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = { label: string; onpress: () => void; repeat?: boolean; class?: string; children: Snippet };
  let { label, onpress, repeat = false, class: className = '', children }: Props = $props();

  const FIRST_REPEAT = 450;
  const NEXT_REPEAT = 180;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function fire() {
    navigator.vibrate?.(12);
    onpress();
  }

  function again() {
    fire();
    timer = setTimeout(again, NEXT_REPEAT);
  }

  function down(event: PointerEvent) {
    if (!repeat || event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    fire();
    timer = setTimeout(again, FIRST_REPEAT);
  }

  function release() {
    clearTimeout(timer);
  }

  // במקש חוזר הלחיצה כבר טופלה ב־pointerdown; כאן נשארת רק הפעלה מהמקלדת (detail = 0).
  function click(event: MouseEvent) {
    if (!repeat || event.detail === 0) fire();
  }

  $effect(() => release);
</script>

<button
  type="button"
  class={className}
  aria-label={label}
  title={label}
  onpointerdown={down}
  onpointerup={release}
  onpointercancel={release}
  onlostpointercapture={release}
  oncontextmenu={(event) => event.preventDefault()}
  onclick={click}>{@render children()}</button
>
