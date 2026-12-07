#!/usr/bin/env node
// A web page for choosing music and playing it:  npx dlna.js
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { watch } from 'dlna.js';

// Any device on your network can open the page. With HOST=localhost, only this computer can.
const host = process.env.HOST;
const port = Number(process.env.PORT ?? 3000);

// Web sites have a full domain name. Refusing one keeps them from using the page through your browser.
const LOCAL_NAME = /^([\w-]+(\.local)?|\d+(\.\d+){3}|\[[\da-f:]+\])(:\d+)?$/i;

const watcher = await watch({ interfaces: process.env.INTERFACES?.split(',') });
const queues = new Map();

class NotFound extends Error {}

function device(id) {
  const found = watcher.devices.get(id);
  if (!found) throw new NotFound('This device is no longer on the network.');
  return found;
}

function queue(id) {
  const player = device(id);
  let entry = queues.get(id);
  // A device that left and came back is a new object, and needs a new queue.
  if (entry?.device !== player) {
    entry?.queue.close();
    entry = { device: player, queue: player.queue(), error: null };
    const current = entry;
    entry.queue.subscribe((state, error) => {
      if (error) current.error = error.message;
      else if (state.phase === 'playing') current.error = null;
    });
    queues.set(id, entry);
  }
  return entry;
}

const isPlayable = (item) => item.kind === 'audio' || item.kind === 'video';

const read = {
  '/api/devices': () =>
    [...watcher.devices.values()].map(({ id, name, isRenderer, isServer }) => ({ id, name, isRenderer, isServer })),

  '/api/browse': async ({ server, folder }) => {
    const items = await Array.fromAsync(device(server).browse(folder || undefined));
    return items.map((item) => ({ id: item.id, title: item.title, artist: item.artist, art: item.art, kind: item.kind, duration: item.duration }));
  },

  '/api/state': ({ player }) => {
    const { queue: { state }, error } = queue(player);
    return {
      phase: state.phase,
      current: state.current,
      position: state.position,
      duration: state.duration,
      tracks: state.entries.map(({ key, track }) => ({ key, title: track.title, artist: track.artist, art: track.art, duration: track.duration })),
      error
    };
  },

  '/api/volume': async ({ player }) => {
    const target = device(player);
    // Some players have a volume but no mute.
    const [level, muted] = await Promise.all([target.volume(), target.mute().catch(() => false)]);
    return { level, muted };
  }
};

const write = {
  /** Plays the folder that holds the chosen item, starting from that item. */
  async play({ player, server, folder, item }) {
    const target = queue(player);
    const tracks = (await Array.fromAsync(device(server).browse(folder || undefined))).filter(isPlayable);
    const start = tracks.findIndex((track) => track.id === item);
    if (start < 0) throw new NotFound('This item is no longer in the folder.');
    target.error = null;
    await target.queue.play(tracks, start);
  },
  jump: ({ player, key }) => queue(player).queue.jump(key),
  next: ({ player }) => queue(player).queue.next(),
  previous: ({ player }) => queue(player).queue.previous(),
  pause: ({ player }) => queue(player).queue.pause(),
  resume: ({ player }) => queue(player).queue.resume(),
  stop: ({ player }) => queue(player).queue.stop(),
  seek: ({ player, seconds }) => queue(player).queue.seek(seconds),
  volume: ({ player, level }) => device(player).volume(level),
  mute: ({ player, muted }) => device(player).mute(muted)
};

async function readBody(request) {
  let text = '';
  for await (const chunk of request.setEncoding('utf8')) {
    text += chunk;
    if (text.length > 10_000) throw new Error('Too long');
  }
  return JSON.parse(text);
}

const server = createServer(async (request, response) => {
  const send = (status, value) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value ?? null));
  try {
    if (!LOCAL_NAME.test(request.headers.host ?? '')) return send(403, { error: 'Forbidden' });
    const url = new URL(request.url, 'http://localhost');
    if (request.method === 'GET' && url.pathname === '/') {
      const page = await readFile(new URL('index.html', import.meta.url));
      return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
    }
    if (request.method === 'GET' && Object.hasOwn(read, url.pathname)) {
      return send(200, await read[url.pathname](Object.fromEntries(url.searchParams)));
    }
    const action = url.pathname.replace('/api/', '');
    if (request.method === 'POST' && Object.hasOwn(write, action)) {
      if (request.headers['content-type'] !== 'application/json') return send(415, { error: 'Send JSON' });
      await write[action](await readBody(request));
      return send(200);
    }
    send(404, { error: 'Not found' });
  } catch (error) {
    send(error instanceof NotFound ? 404 : 502, { error: error.message });
  }
});

server.on('listening', () => {
  const { port } = server.address();
  console.log(`Open http://localhost:${port}`);
  if (host) return;
  for (const { address, family, internal } of Object.values(networkInterfaces()).flat()) {
    if (family === 'IPv4' && !internal) console.log(`On your phone: http://${address}:${port}`);
  }
});
server.on('error', (error) => {
  // Another program often holds port 3000. Use any free one, unless a port was asked for.
  if (error.code === 'EADDRINUSE' && !process.env.PORT) return server.listen(0, host);
  console.error(error.message);
  process.exit(1);
});
server.listen(port, host);
