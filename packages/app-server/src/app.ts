import { join, normalize, sep } from 'node:path';
import type { Watcher } from 'dlna.js';
import { Hono } from 'hono';
import type { Config } from './config.ts';
import { images } from './images.ts';
import { media } from './media.ts';
import { createPlayers, playerRoutes } from './players.ts';
import { presets } from './presets.ts';
import { publicTv, type PublicTv, type TvStore } from './tvs.ts';
import { webos } from './webos.ts';
import { wol, type Power } from './wol.ts';

export interface Parts {
  config: Config;
  tvs: TvStore;
  /** בלי DLNA: null. */
  watcher: Watcher | null;
  /** בלי הדלקה מרחוק: null. */
  power: Power | null;
}

/** מחבר את המודולים הפעילים. כל מודול עובד גם כשהאחרים כבויים. */
export function createApp({ config, tvs, watcher, power }: Parts) {
  const app = new Hono();
  const relay = config.modules.has('webos') ? webos(tvs) : null;
  const players = watcher ? createPlayers(() => tvs.all(), watcher, power) : null;

  app.use('/api/*', async (c, next) => {
    // דף באתר אחר לא יכול לשלוח פקודות למסך.
    if (c.req.method !== 'GET' && c.req.header('sec-fetch-site') === 'cross-site') return c.json({ error: 'forbidden' }, 403);
    await next();
  });

  app.get('/api/tvs', (c) => {
    const listed: (PublicTv & { id: string })[] = tvs.all().map((tv) => ({ id: tv.name, ...publicTv(tv) }));
    const others = players?.targets().filter((item) => item.dlnaOnly).map(({ tv }) => ({ id: players.idOf(tv), ...publicTv(tv), dlnaOnly: true })) ?? [];
    return c.json({ tvs: [...listed, ...others], music: !!watcher, remote: !!relay });
  });

  if (relay) app.route('/', relay.routes);
  if (power) app.route('/', wol(power));
  if (watcher && players) {
    app.route('/', media(watcher));
    app.route('/', playerRoutes(players, watcher));
    if (config.modules.has('presets')) app.route('/', presets(config.presetsFile, players, watcher));
  }
  app.route('/', images((host) =>
    tvs.all().some((tv) => tv.ip === host) || !!relay?.isOpen(host) || [...(watcher?.devices.values() ?? [])].some((device) => device.address === host)
  ));
  app.all('/api/*', (c) => c.json({ error: 'לא נמצא' }, 404));

  if (config.modules.has('ui')) {
    app.get('*', async (c) => {
      let path: string;
      try {
        path = normalize(join(config.uiDir, decodeURIComponent(c.req.path)));
      } catch {
        return c.notFound();
      }
      if (path !== config.uiDir && !path.startsWith(config.uiDir + sep)) return c.notFound();
      const file = Bun.file(/[/\\]$/.test(path) || path === config.uiDir ? join(path, 'index.html') : path);
      if (!(await file.exists())) return c.notFound();
      const lasting = c.req.path.includes('/immutable/');
      return new Response(file, { headers: { 'cache-control': lasting ? 'public, max-age=31536000, immutable' : 'no-cache' } });
    });
  }
  return app;
}
