import { expect, test } from 'bun:test';
import { createDlna, type MediaItem } from '../src/index.js';
import { RefusedError, UnsupportedError } from '../src/errors.js';
import { alive, fakeClock, fakeNetwork, settle, TV } from './fake.js';

async function setup(options?: Parameters<typeof fakeNetwork>[0]) {
  const net = fakeNetwork(options);
  return { ...net, device: await net.dlna.connect(TV) };
}

test('discover yields each device once, then ends', async () => {
  const { dlna, clock } = fakeNetwork();
  const names: string[] = [];
  const run = (async () => {
    for await (const device of dlna.discover()) names.push(device.name);
  })();
  await settle();
  expect(names.sort()).toEqual(['NAS', 'TV <salon>']);
  await clock.advance(6000);
  await run;
  expect(names).toHaveLength(2);
});

test('leaving discover early closes it', async () => {
  const { dlna } = fakeNetwork();
  for await (const device of dlna.discover()) {
    expect(device.address).toStartWith('10.0.0.');
    break;
  }
});

test('discover stops when aborted', async () => {
  const { dlna } = fakeNetwork();
  const stop = new AbortController();
  stop.abort();
  for await (const _ of dlna.discover({ signal: stop.signal })) throw new Error('found');
});

test('search sends one request, collects matching raw responses and closes on timeout', async () => {
  const clock = fakeClock();
  const interfaces = ['192.0.2.1'];
  const sent: string[] = [];
  const target = 'urn:example:service:1';
  let closed = false;
  const dlna = createDlna({
    clock,
    async http() { throw new Error('search must not fetch descriptions'); },
    udp: {
      async open(options) {
        expect(options.interfaces).toEqual(interfaces);
        return {
          async send(text) {
            sent.push(text);
            options.onMessage(alive('uuid:announcement', 'http://announcer/'));
            options.onMessage(`HTTP/1.1 200 OK\r\nST: unrelated\r\nUSN: uuid:other\r\nLOCATION: http://other/\r\n`);
            options.onMessage(`HTTP/1.1 200 OK\r\nST: ${target}\r\nUSN: uuid:test::${target}\r\nLOCATION: http://device/\r\nX-Vendor: Example\r\n`);
          },
          async close() { closed = true; }
        };
      }
    }
  });
  const pending = dlna.search(target, { interfaces, timeout: 100 });
  await clock.advance(99);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain(`\r\nST: ${target}\r\n`);
  expect(closed).toBe(false);
  await clock.advance(1);
  expect(await pending).toEqual([{
    udn: 'uuid:test',
    location: 'http://device/',
    headers: { ST: target, USN: `uuid:test::${target}`, LOCATION: 'http://device/', 'X-VENDOR': 'Example' }
  }]);
  expect(closed).toBe(true);
});

test('search returns collected answers when aborted and skips work if already aborted', async () => {
  const { dlna } = fakeNetwork();
  const stop = new AbortController();
  const pending = dlna.search('ssdp:all', { signal: stop.signal });
  await settle();
  stop.abort();
  expect((await pending).map(({ udn }) => udn)).toEqual(['uuid:tv', 'uuid:nas']);
  expect(await dlna.search('ssdp:all', { signal: stop.signal })).toEqual([]);
});

test('watch reports coming and going', async () => {
  const { dlna, say, clock } = fakeNetwork();
  const log: string[] = [];
  const watcher = await dlna.watch({ onFound: (d) => log.push(`+${d.id}`), onLost: (d) => log.push(`-${d.id}`) });
  await settle();
  expect(log.sort()).toEqual(['+uuid:nas', '+uuid:tv']);
  say('NOTIFY * HTTP/1.1\r\nNTS: ssdp:byebye\r\nNT: x\r\nUSN: uuid:tv::x\r\n\r\n');
  expect(log.at(-1)).toBe('-uuid:tv');
  say(alive('uuid:tv', TV));
  await settle();
  expect(watcher.devices.size).toBe(2);
  await clock.advance(300_000);
  expect(watcher.devices.size).toBe(2);
  await watcher.close();
});

test('a device whose details fail to load is tried again', async () => {
  const { dlna, tv, clock } = fakeNetwork();
  tv.dead = true;
  let errors = 0;
  const watcher = await dlna.watch({ onError: () => errors++ });
  await settle();
  expect(watcher.devices.has('uuid:tv')).toBe(false);
  expect(errors).toBeGreaterThan(0);
  tv.dead = false;
  await clock.advance(31_000);
  expect(watcher.devices.has('uuid:tv')).toBe(true);
  await watcher.close();
});

test('browse fetches a large folder in full', async () => {
  const { dlna } = fakeNetwork({ folderSize: 450 });
  const nas = await dlna.connect('http://10.0.0.9:8200/root.xml');
  const items = await Array.fromAsync(nas.browse());
  expect(items).toHaveLength(450);
  expect(items[449]!.title).toBe('Song 449 & more');
});

test('play picks the format the player lists', async () => {
  const { device, tv, dlna } = await setup();
  const nas = await dlna.connect('http://10.0.0.9:8200/root.xml');
  for await (const item of nas.browse()) {
    await device.play(item);
    break;
  }
  expect(tv.url).toBe('http://10.0.0.9/a0.mp3');
  expect(tv.state).toBe('PLAYING');
});

test('subtitles reach the player', async () => {
  const { device, tv } = await setup();
  const item: MediaItem = { id: '1', parentId: '0', title: 'סרט', kind: 'video', resources: [{ url: 'http://h/a.mp4', protocolInfo: 'http-get:*:video/mp4:*', mime: 'video/mp4' }] };
  await device.play({ ...item, subtitles: 'http://h/a.srt' });
  expect(tv.metadata).toContain('>http://h/a.srt</sec:CaptionInfoEx>');
  await device.queue().play([{ url: 'http://h/b.mp4', subtitles: 'http://h/b.srt' }]);
  expect(tv.metadata).toContain('>http://h/b.srt</sec:CaptionInfoEx>');
});

test('play waits for a player that is not ready yet', async () => {
  const { device, tv, clock } = await setup();
  tv.refuseOnce = 2;
  const playing = device.play('http://h/a.mp3');
  await clock.advance(5000);
  await playing;
  expect(tv.state).toBe('PLAYING');
});

test('errors say what went wrong', async () => {
  const { device } = await setup();
  await expect(device.call('AVTransport', 'Nothing')).rejects.toBeInstanceOf(RefusedError);
  await expect(Array.fromAsync(device.browse())).rejects.toBeInstanceOf(UnsupportedError);
});

test('volume', async () => {
  const { device } = await setup();
  expect(await device.volume(140)).toBe(100);
  expect(await device.volume()).toBe(100);
});

const songs = ['http://h/a.mp3', 'http://h/b.mp3', 'http://h/c.mp3'];
for (const supportsNext of [true, false]) {
  test(`three tracks play to the end, ${supportsNext ? 'with' : 'without'} next-track support`, async () => {
    const { device, tv, play } = await setup({ supportsNext });
    const player = device.queue();
    await player.play(songs);
    const heard = new Set<string>();
    for (let i = 0; i < 110 && player.state.phase !== 'idle'; i++) {
      heard.add(tv.url);
      await play(1);
    }
    expect([...heard]).toEqual(songs);
    expect(player.state.phase).toBe('idle');
    player.close();
  });
}

test('a player that goes silent ends the queue with an error', async () => {
  const { device, tv, play } = await setup();
  const player = device.queue();
  const errors: unknown[] = [];
  player.subscribe((_, error) => error && errors.push(error));
  await player.play(songs);
  await play(3);
  tv.dead = true;
  await play(40);
  expect(player.state.phase).toBe('idle');
  expect(errors).toHaveLength(1);
  player.close();
});

test('pause and resume are seen right away', async () => {
  const { device, play } = await setup();
  const player = device.queue();
  await player.play(songs);
  await play(2);
  await player.pause();
  expect(player.state.phase).toBe('paused');
  await player.resume();
  expect(player.state.phase).toBe('playing');
  player.close();
});
