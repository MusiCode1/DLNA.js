import { parseXml, escapeXml } from '../src/core/index.js';
import { findNode } from '../src/core/xml.js';
import { createDlna } from '../src/dlna.js';
import type { Ports } from '../src/ports.js';

/** Time that moves only when every task is asleep. */
export function fakeClock() {
  let now = 0;
  let sleepers: { at: number; done: () => void }[] = [];
  return {
    now: () => now,
    sleep(ms: number, signal?: AbortSignal) {
      return new Promise<void>((resolve) => {
        if (signal?.aborted) return resolve();
        const sleeper = { at: now + ms, done: resolve };
        sleepers.push(sleeper);
        signal?.addEventListener('abort', () => {
          sleepers = sleepers.filter((item) => item !== sleeper);
          resolve();
        }, { once: true });
      });
    },
    async advance(ms: number) {
      const end = now + ms;
      await settle();
      for (;;) {
        sleepers.sort((a, b) => a.at - b.at);
        const next = sleepers[0];
        if (!next || next.at > end) break;
        sleepers.shift();
        now = next.at;
        next.done();
        await settle();
      }
      now = end;
      await settle();
    }
  };
}

export const settle = async () => {
  for (let i = 0; i < 60; i++) await Promise.resolve();
  await new Promise((resolve) => setImmediate(resolve));
};

export const TV = 'http://10.0.0.5:1111/desc.xml';
export const NAS = 'http://10.0.0.9:8200/root.xml';

const service = (name: string) =>
  `<service><serviceType>urn:schemas-upnp-org:service:${name}:1</serviceType><serviceId>urn:upnp-org:serviceId:${name}</serviceId><SCPDURL>/${name}.xml</SCPDURL><controlURL>/control/${name}</controlURL><eventSubURL>/event/${name}</eventSubURL></service>`;
export const describe_ = (udn: string, type: string, name: string, services: string[]) =>
  `<?xml version="1.0"?><root xmlns="urn:schemas-upnp-org:device-1-0"><device><deviceType>urn:schemas-upnp-org:device:${type}:1</deviceType><friendlyName>${escapeXml(name)}</friendlyName><manufacturer>Acme</manufacturer><UDN>${udn}</UDN><serviceList>${services.map(service).join('')}</serviceList></device></root>`;

export const alive = (udn: string, location: string, age = 1800) =>
  `NOTIFY * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nCACHE-CONTROL: max-age=${age}\r\nLOCATION: ${location}\r\nNTS: ssdp:alive\r\nNT: upnp:rootdevice\r\nUSN: ${udn}::upnp:rootdevice\r\n\r\n`;

/** A network with one TV and one media server. */
export function fakeNetwork({ supportsNext = true, folderSize = 450 } = {}) {
  const clock = fakeClock();
  const listeners = new Set<(text: string) => void>();
  const tv = { state: 'NO_MEDIA_PRESENT', url: '', metadata: '', next: '', position: 0, duration: 30, volume: 10, muted: false, log: [] as string[], refuseOnce: 0, dead: false };
  const answer = (action: string, values: Record<string, string | number> = {}) => ({
    status: 200,
    text: `<s:Envelope xmlns:s="x"><s:Body><u:${action}Response xmlns:u="y">${Object.entries(values).map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`).join('')}</u:${action}Response></s:Body></s:Envelope>`
  });
  const refuse = (code: number) => ({
    status: 500,
    text: `<s:Envelope xmlns:s="x"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>UPnPError</faultstring><detail><UPnPError xmlns="z"><errorCode>${code}</errorCode><errorDescription>Nope</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>`
  });
  const time = (seconds: number) => `0:${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  const ports: Ports = {
    clock,
    udp: {
      async open({ onMessage }) {
        listeners.add(onMessage);
        return {
          async send(text) {
            if (!text.startsWith('M-SEARCH')) return;
            queueMicrotask(() => {
              for (const [udn, location] of [['uuid:tv', TV], ['uuid:nas', NAS]]) {
                onMessage(`HTTP/1.1 200 OK\r\nCache-Control: max-age=60\r\nLocation: ${location}\r\nST: x\r\nUSN: ${udn}::urn:x\r\n\r\n`);
              }
            });
          },
          async close() {
            listeners.delete(onMessage);
          }
        };
      }
    },
    async http({ url, body = '', headers }) {
      if (tv.dead && url.includes('10.0.0.5')) throw new Error('dead');
      if (url === TV) return { status: 200, text: describe_('uuid:tv', 'MediaRenderer', 'TV <salon>', ['AVTransport', 'RenderingControl', 'ConnectionManager']) };
      if (url === NAS) return { status: 200, text: describe_('uuid:nas', 'MediaServer', 'NAS', ['ContentDirectory']) };
      const action = /#(\w+)"/.exec(headers?.SOAPAction ?? '')![1]!;
      const call = findNode(parseXml(body), action)!;
      const arg = (name: string) => call.children.find((item) => item.name === name)?.text ?? '';
      switch (action) {
        case 'SetAVTransportURI':
          tv.log.push(`set ${arg('CurrentURI')}`);
          tv.metadata = arg('CurrentURIMetaData');
          Object.assign(tv, { url: arg('CurrentURI'), state: 'STOPPED', position: 0, next: '' });
          return answer(action);
        case 'SetNextAVTransportURI':
          if (!supportsNext) return refuse(602);
          tv.log.push(`next ${arg('NextURI')}`);
          tv.next = arg('NextURI');
          return answer(action);
        case 'Play':
          if (tv.refuseOnce-- > 0) return refuse(701);
          tv.state = 'PLAYING';
          return answer(action);
        case 'Pause':
          tv.state = 'PAUSED_PLAYBACK';
          return answer(action);
        case 'Stop':
          tv.log.push('stop');
          tv.state = 'STOPPED';
          return answer(action);
        case 'GetTransportInfo':
          return answer(action, { CurrentTransportState: tv.state });
        case 'GetPositionInfo':
          return answer(action, { TrackURI: tv.url, RelTime: time(tv.position), TrackDuration: time(tv.duration) });
        case 'GetVolume':
          return answer(action, { CurrentVolume: tv.volume });
        case 'SetVolume':
          tv.volume = Number(arg('DesiredVolume'));
          return answer(action);
        case 'GetProtocolInfo':
          return answer(action, { Source: '', Sink: 'http-get:*:audio/mpeg:*,http-get:*:video/mp4:*' });
        case 'Browse': {
          const start = Number(arg('StartingIndex'));
          const count = Math.min(Number(arg('RequestedCount')) || folderSize, folderSize - start);
          const items = Array.from({ length: count }, (_, i) => `<item id="i${start + i}" parentID="0"><dc:title>Song ${start + i} &amp; more</dc:title><upnp:class>object.item.audioItem</upnp:class><res protocolInfo="http-get:*:audio/flac:*">http://10.0.0.9/a${start + i}.flac</res><res protocolInfo="http-get:*:audio/mpeg:*" duration="0:00:30.000">http://10.0.0.9/a${start + i}.mp3</res></item>`).join('');
          return answer(action, { Result: `<DIDL-Lite xmlns:dc="a" xmlns:upnp="b">${items}</DIDL-Lite>`, NumberReturned: count, TotalMatches: folderSize });
        }
        default:
          return refuse(401);
      }
    }
  };

  return {
    ports,
    clock,
    tv,
    dlna: createDlna(ports),
    say: (text: string) => listeners.forEach((listener) => listener(text)),
    /** The TV plays on for this many seconds, moving to the track it holds next when one ends. */
    async play(seconds: number) {
      for (let i = 0; i < seconds; i++) {
        if (tv.state === 'PLAYING' && ++tv.position >= tv.duration) {
          if (tv.next) Object.assign(tv, { url: tv.next, next: '', position: 0 });
          else tv.state = 'STOPPED';
        }
        await clock.advance(1000);
      }
    }
  };
}
