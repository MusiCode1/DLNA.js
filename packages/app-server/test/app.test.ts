import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addKey, takeKey } from 'lg-webos-remote';
import { fakeNetwork, settle } from '../../dlna-core/test/fake.ts';
import { createApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';
import { openTvs } from '../src/tvs.ts';
import { tvTarget } from '../src/webos.ts';

let dir: string;
beforeAll(async () => void (dir = await mkdtemp(join(tmpdir(), 'app-'))));
afterAll(() => rm(dir, { recursive: true }));

async function setup({ on = true, listed = true, modules }: { on?: boolean; listed?: boolean; modules?: string } = {}) {
  const tvsFile = join(dir, `${crypto.randomUUID()}.json`);
  await Bun.write(tvsFile, JSON.stringify(listed ? [{ name: 'Salon', ip: '10.0.0.5', 'mac-address': 'AA:BB:CC:00:00:05', wol_broadcast: '10.0.0.255', 'client-key': 'secret' }] : []));
  await Bun.write(join(dir, 'presets.json'), JSON.stringify({ p: { renderer: { macAddress: 'aa-bb-cc-00-00-05' }, mediaServer: { udn: 'nas', folder: { objectId: '0' } } } }));
  const net = fakeNetwork({ folderSize: 3 });
  const power = { on, log: [] as string[], async wake(mac: string, to?: string) { power.log.push(`${mac} ${to}`); power.on = true; }, isAwake: async () => power.on };
  const config = readConfig({ MODULES: modules, PRESETS_FILE: join(dir, 'presets.json'), UI_DIR: dir }, dir);
  const watcher = config.modules.has('dlna') ? await net.dlna.watch() : null;
  await settle();
  const tvs = await openTvs(tvsFile);
  const app = createApp({ config, tvs, watcher, power: config.modules.has('wol') ? power : null });
  const post = (path: string, body: object, headers = {}) => app.request(path, { method: 'POST', body: JSON.stringify(body), headers });
  const get = async (path: string) => (await app.request(path)).json() as any;
  return { app, net, power, tvs, tvsFile, post, get };
}

const until = async (check: () => boolean) => {
  for (let i = 0; i < 300 && !check(); i++) await Bun.sleep(10);
  expect(check()).toBe(true);
};

test('רשימת המסכים לא מגלה מפתחות', async () => {
  const { app } = await setup();
  const text = await (await app.request('/api/tvs')).text();
  expect(text).toContain('Salon');
  expect(text).not.toContain('secret');
});

test('נגן DLNA שאינו ברשימה מופיע בה', async () => {
  const { get, post, net } = await setup({ listed: false });
  expect((await get('/api/tvs')).tvs).toEqual([{ id: 'uuid:tv', name: 'TV <salon>', ip: '10.0.0.5', dlnaOnly: true }]);
  await post('/api/players/uuid:tv', { action: 'play', server: 'uuid:nas', folder: '0' });
  await until(() => net.tv.state === 'PLAYING');
});

test('שיר במסך כבוי: נדלק ומנגן מהשיר שנבחר', async () => {
  const { post, net, power } = await setup({ on: false });
  expect((await post('/api/players/Salon', { action: 'play', server: 'uuid:nas', folder: '0', item: 'i1' })).status).toBe(200);
  await until(() => net.tv.state === 'PLAYING');
  expect(net.tv.url).toBe('http://10.0.0.9/a1.mp3');
  expect(power.log).toEqual(['AA:BB:CC:00:00:05 10.0.0.255']);
}, 10_000);

test('האירועים מראים מה מתנגן', async () => {
  const { app, post, net } = await setup();
  await post('/api/players/Salon', { action: 'play', server: 'uuid:nas', folder: '0' });
  await until(() => net.tv.state === 'PLAYING');
  await net.clock.advance(1000);
  const reader = (await app.request('/api/players/Salon/events')).body!.getReader();
  const view = JSON.parse(new TextDecoder().decode((await reader.read()).value).replace('data: ', ''));
  expect(view).toMatchObject({ stage: 'done', phase: 'playing' });
  expect(view.entries.map((entry: any) => entry.title)).toEqual(['Song 0 & more', 'Song 1 & more', 'Song 2 & more']);
  await reader.cancel();
  expect((await post('/api/players/Salon', { action: 'pause' })).status).toBe(200);
  expect(net.tv.state).toBe('PAUSED_PLAYBACK');
  expect((await post('/api/players/Salon', { action: 'explode' })).status).toBe(400);
});

test('פריסט מנגן, ובפעם השנייה עוצר', async () => {
  const { app, net } = await setup();
  expect((await app.request('/api/play-preset/p')).status).toBe(200);
  expect(net.tv.state).toBe('PLAYING');
  expect((await app.request('/api/play-preset/p')).status).toBe(409);
  expect(net.tv.state).toBe('STOPPED');
  expect((await app.request('/api/play-preset/constructor')).status).toBe(404);
});

test('כל מודול עובד לבד', async () => {
  const remote = await setup({ modules: 'webos,wol' });
  expect(await remote.get('/api/tvs')).toMatchObject({ music: false, remote: true });
  expect((await remote.app.request('/api/media')).status).toBe(404);
  expect(await (await remote.post('/api/wake', { ipAddress: '10.0.0.5', dryRun: true })).json()).toEqual({ status: 'awake' });
  const music = await setup({ modules: 'dlna' });
  expect(await music.get('/api/tvs')).toMatchObject({ music: true, remote: false });
  expect((await music.post('/api/wake', {})).status).toBe(404);
  await music.post('/api/players/Salon', { action: 'play', server: 'uuid:nas', folder: '0' });
  await until(() => music.net.tv.state === 'PLAYING');
});

test('גישה רק למכשירים מוכרים', async () => {
  const { app, post } = await setup();
  for (const url of ['http://127.0.0.1/', 'http://10.0.0.77/', 'file:///etc/passwd', 'x']) {
    expect((await app.request(`/proxy?url=${encodeURIComponent(url)}`)).status).toBeGreaterThanOrEqual(400);
  }
  expect(tvTarget('wss://10.0.0.5:3001')).not.toBeNull();
  for (const bad of ['wss://example.com:3001', 'ws://127.0.0.1:3000', 'ws://10.0.0.5:22', 'http://10.0.0.5:3000', undefined]) expect(tvTarget(bad)).toBeNull();
  expect((await post('/api/wake', {}, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
  await Bun.write(join(dir, '..', 'app-outside.txt'), 'x');
  expect((await app.request('/..%2fapp-outside.txt')).status).toBe(404);
  await rm(join(dir, '..', 'app-outside.txt'));
});

test('מפתח חיבור נשאר בשרת', async () => {
  const { tvs, tvsFile } = await setup();
  expect(JSON.parse(addKey('{"type":"register","payload":{"a":1}}', 'k')).payload).toEqual({ a: 1, 'client-key': 'k' });
  expect(addKey('{"type":"request"}', 'k')).toBe('{"type":"request"}');
  const taken = takeKey('{"type":"registered","payload":{"client-key":"new"}}');
  expect(taken.key).toBe('new');
  expect(taken.text).not.toContain('new');
  await tvs.saveKey('10.0.0.5', 'new');
  expect((await Bun.file(tvsFile).json())[0]).toMatchObject({ name: 'Salon', 'client-key': 'new', wol_broadcast: '10.0.0.255' });
});
