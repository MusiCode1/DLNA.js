import { Hono } from 'hono';
import { DlnaError, type Device, type MediaItem, type Watcher } from 'dlna.js';

export const plainId = (id: string) => id.replace(/^uuid:/i, '').toLowerCase();

export function findDevice(watcher: Watcher, id: string): Device | undefined {
  return [...watcher.devices.values()].find((device) => plainId(device.id) === plainId(id));
}

export const isPlayable = (item: MediaItem) => (item.kind === 'audio' || item.kind === 'video') && item.resources.length > 0;

export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'he', { numeric: true });

/** עיון בשרתי המדיה. */
export function media(watcher: Watcher) {
  return new Hono()
    .get('/api/media', (c) => c.json([...watcher.devices.values()].filter((device) => device.isServer).map(({ id, name }) => ({ id, name })).sort(byName)))
    .get('/api/media/:id/items', async (c) => {
      const server = findDevice(watcher, c.req.param('id'));
      if (!server?.isServer) return c.json({ error: 'שרת המדיה לא זמין כרגע.' }, 404);
      try {
        const items = await Array.fromAsync(server.browse(c.req.query('folder') || '0', { signal: c.req.raw.signal }));
        return c.json(items.map(({ resources, parentId, ...item }) => ({ ...item, playable: isPlayable({ resources, parentId, ...item }) })));
      } catch (error) {
        if (!(error instanceof DlnaError)) throw error;
        return c.json({ error: 'שרת המדיה לא ענה.' }, 500);
      }
    });
}
