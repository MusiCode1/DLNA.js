<script lang="ts">
  import { remote } from '$lib/remote.svelte';
  import { t } from '$lib/texts';
  import Sheet from './Sheet.svelte';

  let { onclose }: { onclose: () => void } = $props();
  let text = $state('');

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (text.trim() && (await remote.showMessage(text.trim()))) onclose();
  }
</script>

<Sheet title={t.message} {onclose}>
  <form onsubmit={submit}>
    <label class="field">
      <span>{t.messageLabel}</span>
      <input bind:value={text} dir="auto" autocomplete="off" />
    </label>
    <button type="submit" class="key primary" disabled={!text.trim()}>{t.messageSend}</button>
    <button type="button" class="key" onclick={onclose}>{t.cancel}</button>
  </form>
</Sheet>

<style>
  form {
    display: grid;
    gap: 0.75rem;
  }
</style>
