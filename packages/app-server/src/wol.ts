import { Hono } from 'hono';
import { isPrivateIp } from './tvs.ts';

export interface Power {
  wake(mac: string, broadcast?: string): Promise<void>;
  isAwake(ip: string): Promise<boolean>;
}

const MAC = /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i;
const seconds = (value: unknown, fallback: number) => (typeof value === 'number' && value >= 0 ? Math.min(value, 90) : fallback);

export async function waitAwake(power: Power, ip: string, timeout: number, signal?: AbortSignal): Promise<boolean> {
  const end = Date.now() + timeout;
  for (;;) {
    if (signal?.aborted) return false;
    if (await power.isAwake(ip)) return true;
    if (Date.now() >= end) return false;
    await Bun.sleep(1000);
  }
}

export function wol(power: Power) {
  return new Hono().post('/api/wake', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const { ipAddress, macAddress, broadcast, dryRun } = body;
    const bad = (message: string) => c.json({ status: 'error', message }, 400);
    if (typeof ipAddress !== 'string' || !isPrivateIp(ipAddress)) return bad('כתובת ה־IP אינה תקינה.');
    if (broadcast !== undefined && broadcast !== '255.255.255.255' && !isPrivateIp(String(broadcast))) return bad('כתובת השידור אינה תקינה.');
    if (!dryRun) {
      if (typeof macAddress !== 'string' || !MAC.test(macAddress)) return bad('כתובת ה־MAC אינה תקינה.');
      try {
        await power.wake(macAddress, broadcast);
      } catch (error) {
        return c.json({ status: 'error', message: `פקודת ההדלקה לא נשלחה: ${error}` }, 500);
      }
      await Bun.sleep(seconds(body.waitBeforePingSeconds, 5) * 1000);
    }
    const awake = await waitAwake(power, ipAddress, seconds(body.pingTotalTimeoutSeconds, 45) * 1000);
    return c.json({ status: awake ? 'awake' : 'offline' });
  });
}
