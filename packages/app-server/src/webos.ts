import { Hono } from 'hono';
import { createBunWebSocket } from 'hono/bun';
import { addKey, takeKey } from 'lg-webos-remote';
import { isPrivateIp, type TvStore } from './tvs.ts';

export const { upgradeWebSocket, websocket } = createBunWebSocket();

/** לאיזה מסך מותר לחבר: כתובת פנימית, בפורטים של webOS בלבד. */
export function tvTarget(value: string | undefined): URL | null {
  try {
    const url = new URL(value ?? '');
    return /^wss?:$/.test(url.protocol) && /^(3000|3001)$/.test(url.port) && isPrivateIp(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

/** מעביר הודעות בין הדפדפן למסך. מפתחות החיבור לא עוברים לדפדפן. */
export function webos(tvs: TvStore) {
  const open = new Map<string, number>();
  const count = (host: string, by: number) => open.set(host, Math.max(0, (open.get(host) ?? 0) + by));

  const routes = new Hono().get(
    '/ws',
    upgradeWebSocket((c) => {
      const target = tvTarget(c.req.query('targetUrl'));
      let tv: WebSocket | undefined;
      return {
        onOpen(_, client) {
          if (!target) return client.close(1008, 'target not allowed');
          const host = target.hostname;
          count(host, 1);
          const socket = new WebSocket(target, { tls: { rejectUnauthorized: false } } as any);
          tv = socket;
          const known = () => tvs.all().some((item) => item.ip === host);
          socket.onopen = () => client.send('{"type":"proxy_connected"}');
          socket.onmessage = ({ data }) => {
            const taken = known() ? takeKey(String(data)) : { text: String(data) };
            if ('key' in taken && taken.key) void tvs.saveKey(host, taken.key).catch((error) => console.error('שמירת מפתח נכשלה', error));
            client.send(taken.text);
          };
          socket.onclose = () => client.close(1000, 'tv closed');
          socket.onerror = () => client.close(1011, 'tv error');
        },
        onMessage({ data }) {
          if (!target || tv?.readyState !== WebSocket.OPEN) return;
          tv.send(addKey(String(data), tvs.all().find((item) => item.ip === target.hostname)?.['client-key']));
        },
        onClose() {
          if (target) count(target.hostname, -1);
          tv?.close();
        }
      };
    })
  );
  return { routes, isOpen: (host: string) => (open.get(host) ?? 0) > 0 };
}
