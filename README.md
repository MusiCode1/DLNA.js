# dlna.js

A DLNA / UPnP client for Node.js and Bun. Find the TVs, speakers and media servers on your network, browse their files, and control playback.

No dependencies. Works with Node.js 22.12 or later, and with Bun. Written in TypeScript.

![The demo: a music library, the queue, and a player bar](https://raw.githubusercontent.com/MusiCode1/DLNA.js/main/docs/demo-light.png)

<p>
  <img src="https://raw.githubusercontent.com/MusiCode1/DLNA.js/main/docs/demo-dark.png" width="73%" alt="The demo in dark mode">
  <img src="https://raw.githubusercontent.com/MusiCode1/DLNA.js/main/docs/demo-phone.png" width="21.5%" alt="The demo on a phone">
</p>

The pictures show the [demo](#try-the-demo). To run it on your network:

```bash
npx dlna.js
```

To use the library in your code:

```bash
npm install dlna.js
```

## Quick start

Save as `devices.mjs` and run `node devices.mjs`:

```js
import { discover } from 'dlna.js';

for await (const device of discover()) {
  console.log(device.name, device.address, device.isRenderer ? '(player)' : '(media server)');
}
```

Play something on a TV:

```js
for await (const device of discover()) {
  if (device.isRenderer) {
    await device.play('http://192.168.1.10/song.mp3');
    break;
  }
}
```

The TV fetches the file itself, so the address must be one the TV can reach. Most players accept `http:` only, not `https:`.

## Try the demo

A small web page that finds your players and media servers, and plays from one on the other:

```bash
npx dlna.js
```

Then open the address it prints, on the computer or on your phone. There is no password, so anyone on your network can use the page. To keep it to this computer, set `HOST=localhost`. To use another port, set `PORT`. The code is in [examples/demo](https://github.com/MusiCode1/DLNA.js/tree/main/examples/demo).

## Browse a media server

```js
for await (const item of server.browse()) {
  console.log(item.kind, item.title);        // folder | audio | video | image | other
}

for await (const item of server.browse(folder)) await tv.play(item);
```

Large folders are fetched piece by piece as you go through them. `play` picks a format the player supports.

## Subtitles

```js
await tv.play({ url: 'http://192.168.1.10/movie.mp4', subtitles: 'http://192.168.1.10/movie.srt' });
await tv.play({ ...item, subtitles: 'http://192.168.1.10/movie.srt' });
```

When a media server lists subtitles for a video, they are in `item.subtitles` and `play` sends them by itself. Whether they show up depends on the player; `.srt` is the safest choice.

## Control playback

```js
await tv.pause();
await tv.resume();
await tv.seek(90);                 // seconds
await tv.stop();

await tv.volume();                 // 0–100
await tv.volume(25);
await tv.mute(true);

await tv.status();                 // { status: 'playing', url, position, duration }
```

## Play a list

```js
const songs = await Array.fromAsync(server.browse(folder));
const queue = tv.queue();

queue.subscribe((state, error) => {
  if (error) console.error(error);
  console.log(state.phase, state.current, state.position);
});

await queue.play(songs);
await queue.next();
await queue.add([anotherSong], { next: true });
```

| Method | |
|---|---|
| `play(items, start?)` | Replaces the list and starts |
| `add(items, { next? })` | Adds at the end, or after the current track |
| `next()` `previous()` `jump(key)` | Moves between tracks |
| `remove(key)` `move(key, to)` `clear()` | Edits the list |
| `pause()` `resume()` `seek(seconds)` `stop()` | Controls the current track |
| `state` | `entries`, `current`, `phase`, `position`, `duration` |
| `close()` | Stops following the player. What is playing keeps playing |

Your program has to keep running for the list to go on: UPnP players hold one upcoming track at most.

## Follow devices as they come and go

```js
import { watch } from 'dlna.js';

const watcher = await watch({
  onFound: (device) => console.log('+', device.name),
  onLost: (device) => console.log('-', device.name)
});

watcher.devices;                   // Map of the devices present now
await watcher.close();
```

## Search by SSDP target

`search(target, options?)` sends one SSDP `M-SEARCH` per selected interface and collects matching responses for up to `timeout` milliseconds (default 5000). Use `ssdp:all` to accept responses for any target. Each result contains `udn`, `location`, and `headers` with uppercase header names. Aborting returns the responses collected so far.

```js
import { search } from 'dlna.js';

const answers = await search('upnp:rootdevice', { timeout: 3000 });
for (const { udn, location, headers } of answers) {
  console.log(udn, location, headers.SERVER);
}
```

## Options

| Option | For | |
|---|---|---|
| `timeout` | `discover`, `search` | How long to look. Default 5000 ms |
| `signal` | `discover`, `search`, and every device method | An `AbortSignal` |
| `interval` | `watch` | Time between searches. Default 30000 ms |
| `interfaces` | `discover`, `watch`, `search` | Local addresses to look on, such as `['192.168.1.50']`. Default: all |
| `all` | `discover`, `watch` | Include devices that are neither players nor media servers |

## Errors

| Error | Meaning |
|---|---|
| `UnreachableError` | No answer from the device |
| `RefusedError` | The device said no. `code` holds the UPnP code |
| `UnsupportedError` | The device does not have this feature |

All three extend `DlnaError`.

## Nothing found?

- The computer and the devices must be on the same network. Guest Wi-Fi usually blocks this.
- Allow the program through the firewall: it uses UDP port 1900.
- With a VPN or virtual machines, pass `interfaces` with the address of your home network.
- Some TVs answer only while they are on.

## Going deeper

**Any UPnP action:**

```js
await tv.call('RenderingControl', 'GetVolume', { InstanceID: 0, Channel: 'Master' });
```

**Pure functions.** `dlna.js/core` has the protocol without any I/O, and runs anywhere, browsers included:

```js
import { buildSearch, parseSsdp, parseDescription, buildCall, parseCall, parseDidl, stepQueue, plainId, isPlayable } from 'dlna.js/core';
```

**Your own I/O.** Replace the network or the clock, for tests or another runtime:

```js
import { createDlna, nodePorts } from 'dlna.js';

const dlna = createDlna({ ...nodePorts, http: myHttp });
```

## Upgrading

Version 0.2 is a new API. See [MIGRATING.md](./MIGRATING.md).

## License

MIT
