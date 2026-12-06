<script lang="ts">
  import { remote } from '$lib/remote.svelte';
  import { t } from '$lib/texts';
  import Sheet from './Sheet.svelte';

  let { onclose }: { onclose: () => void } = $props();

  function confirm() {
    void remote.turnOff();
    onclose();
  }
</script>

<Sheet title={t.turnOffAsk} {onclose}>
  <button type="button" class="key danger" onclick={confirm}>{t.turnOff}</button>
  <button type="button" class="key" onclick={onclose}>{t.cancel}</button>
</Sheet>
