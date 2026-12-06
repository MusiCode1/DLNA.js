import { Hono } from 'hono';
import type { Watcher } from 'dlna.js';
import { isRunning } from 'scenarios';
import { listPlayable, type Players } from './players.ts';

interface Preset {
  renderer?: { ipAddress?: string; macAddress?: string } | null;
  mediaServer?: { udn?: string; folder?: { objectId?: string } } | null;
}

const plainMac = (mac: string | undefined) => (mac ?? '').replace(/[^0-9a-f]/gi, '').toLowerCase();

/** הפריסטים הקיימים: כתובת אחת שמנגנת תיקייה קבועה במסך קבוע, או עוצרת אם כבר מתנגן בו משהו. */
export function presets(path: string, players: Players, watcher: Watcher) {
  const load = async (): Promise<Record<string, Preset>> => ((await Bun.file(path).exists()) ? Bun.file(path).json() : {});
  return new Hono()
    .get('/api/presets', async (c) => c.json(Object.keys(await load())))
    .get('/api/play-preset/:name', async (c) => {
      const all = await load();
      const name = c.req.param('name');
      const preset = Object.hasOwn(all, name) ? all[name] : undefined;
      const server = preset?.mediaServer?.udn;
      const folder = preset?.mediaServer?.folder?.objectId;
      if (!preset?.renderer || !server || !folder) return c.json({ error: 'הפריסט לא נמצא או לא שלם.' }, 404);
      const { macAddress, ipAddress } = preset.renderer;
      const target =
        players.targets().find(({ tv }) => plainMac(macAddress) && plainMac(tv['mac-address']) === plainMac(macAddress)) ??
        players.targets().find(({ tv }) => tv.ip === ipAddress);
      const session = target && players.session(players.idOf(target.tv));
      if (!session) return c.json({ error: 'המסך של הפריסט לא נמצא ברשימת המסכים.' }, 404);
      if (isRunning(session.play)) {
        session.cancel();
        return c.json({ stopped: true, message: 'ההפעלה בוטלה.' }, 409);
      }
      const renderer = session.renderer();
      const status = await renderer?.status().catch(() => undefined);
      if (renderer && (status?.status === 'playing' || status?.status === 'loading')) {
        await (session.player && session.player.state.phase !== 'idle' ? session.player.stop() : renderer.stop());
        return c.json({ stopped: true, message: 'הניגון נעצר.' }, 409);
      }
      const items = await listPlayable(watcher, server, folder).catch(() => null);
      if (!items?.length) return c.json({ error: 'שרת המדיה לא זמין, או שהתיקייה ריקה.' }, 500);
      const result = await session.start(items, 0);
      return result.stage === 'done' ? c.json({ success: true }) : c.json({ error: result.failure ?? result.stage }, 500);
    });
}
