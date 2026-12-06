<script lang="ts">
  import { isValidIp, isValidMac, normalizeMac } from '$lib/network';
  import { remote } from '$lib/remote.svelte';
  import { t } from '$lib/texts';
  import { MANUAL_NAME } from '$lib/tv-list';
  import Sheet from './Sheet.svelte';

  let { onclose }: { onclose: () => void } = $props();

  const current = remote.selected?.id === MANUAL_NAME ? remote.selected : null;
  let ip = $state(current?.ip ?? '');
  let mac = $state(current?.mac ?? '');
  let key = $state(current?.key ?? '');
  let error = $state('');

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const address = ip.trim();
    const normalized = normalizeMac(mac.trim());
    error = !isValidIp(address) ? t.manualIpBad : mac.trim() && !isValidMac(normalized) ? t.manualMacBad : '';
    if (error) return;
    remote.select({ id: MANUAL_NAME, name: MANUAL_NAME, ip: address, mac: mac.trim() ? normalized : undefined, key: key.trim() || undefined });
    onclose();
  }
</script>

<Sheet title={t.manual} {onclose}>
  <form onsubmit={submit}>
    <label class="field"><span>{t.manualIp}</span><input bind:value={ip} dir="ltr" inputmode="decimal" autocomplete="off" /></label>
    <label class="field"><span>{t.manualMac}</span><input bind:value={mac} dir="ltr" autocomplete="off" /></label>
    <label class="field"><span>{t.manualKey}</span><input bind:value={key} dir="ltr" autocomplete="off" /></label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button type="submit" class="key primary">{t.manualConnect}</button>
    <button type="button" class="key" onclick={onclose}>{t.cancel}</button>
  </form>
</Sheet>

<style>
  form {
    display: grid;
    gap: 0.75rem;
  }
</style>
