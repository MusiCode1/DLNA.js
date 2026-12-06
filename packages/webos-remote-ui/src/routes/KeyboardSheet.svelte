<script lang="ts">
  import { remote } from '$lib/remote.svelte';
  import { t } from '$lib/texts';
  import Sheet from './Sheet.svelte';

  let { onclose }: { onclose: () => void } = $props();
  let text = $state('');

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (text && (await remote.sendText(text))) text = '';
  }
</script>

<Sheet title={t.keyboard} {onclose}>
  <form onsubmit={submit}>
    <label class="field">
      <span>{t.keyboardHint}</span>
      <input bind:value={text} aria-label={t.keyboardLabel} dir="auto" autocomplete="off" />
    </label>
    <button type="submit" class="key primary" disabled={!text}>{t.keyboardSend}</button>
  </form>
  <div class="pair">
    <button type="button" class="key" onclick={() => remote.sendDelete()}>{t.keyboardDelete}</button>
    <button type="button" class="key" onclick={() => remote.sendEnter()}>{t.keyboardEnter}</button>
  </div>
  <button type="button" class="key" onclick={onclose}>{t.close}</button>
</Sheet>

<style>
  form {
    display: grid;
    gap: 0.75rem;
  }

  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.6rem;
  }
</style>
