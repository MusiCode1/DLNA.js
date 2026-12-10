import { expect, test } from 'bun:test';
import * as core from '../src/core/index.js';
import { alive, describe_ } from './fake.js';

test('xml: entities, CDATA, comments, prefixes and broken input', () => {
  const root = core.parseXml('\uFEFF<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x "y">]><!-- <b/> --><n:a q:k="1 &gt; 0" j=\'x>y\'>t&amp;&#x5d0;&nope;<![CDATA[<raw>&amp;]]><b/></n:a>')!;
  expect(root.name).toBe('a');
  expect(root.attrs).toEqual({ k: '1 > 0', j: 'x>y' });
  expect(root.text).toBe('t&א&nope;<raw>&amp;');
  expect(root.children.map((node) => node.name)).toEqual(['b']);
  expect(core.parseXml('')).toBeNull();
  expect(core.parseXml('<a><b>1</a>')!.children[0]!.text).toBe('1');
  expect(core.parseXml('<a title="unclosed')).toBeNull();
});

test('ssdp: answers, announcements and noise', () => {
  expect(core.parseSsdp(alive('uuid:1', 'http://a/', 60))).toMatchObject({ kind: 'alive', udn: 'uuid:1', location: 'http://a/', maxAge: 60, target: 'upnp:rootdevice' });
  expect(core.parseSsdp('NOTIFY * HTTP/1.1\r\nNTS: ssdp:byebye\r\nNT: x\r\nUSN: uuid:1::x\r\n\r\n')).toEqual({ kind: 'gone', udn: 'uuid:1', target: 'x', headers: { NTS: 'ssdp:byebye', NT: 'x', USN: 'uuid:1::x' } });
  expect(core.parseSsdp(core.buildSearch('ssdp:all'))).toBeNull();
  expect(core.parseSsdp('garbage')).toBeNull();
  const reply = 'HTTP/1.1 200 OK\r\nSt: urn:example:service:1\r\nUSN: uuid:1::example\r\nlocation: http://a/\r\nx-vendor: name: value\r\n';
  expect(core.parseSsdp(reply)?.headers).toEqual({ ST: 'urn:example:service:1', USN: 'uuid:1::example', LOCATION: 'http://a/', 'X-VENDOR': 'name: value' });
});

test('registry: found, moved, other network, gone, expired', () => {
  let registry: core.Registry = new Map();
  const apply = (location: string, now: number) => {
    const step = core.applySsdp(registry, { kind: 'alive', udn: 'u', location, maxAge: 10, target: '' }, now);
    registry = step.registry;
    return step.change?.type;
  };
  expect(apply('http://1.1.1.1:1/', 0)).toBe('found');
  expect(apply('http://1.1.1.1:1/', 1000)).toBeUndefined();
  expect(apply('http://2.2.2.2:1/', 2000)).toBeUndefined();
  expect(registry.get('u')!.location).toBe('http://1.1.1.1:1/');
  expect(apply('http://1.1.1.1:9/', 3000)).toBe('moved');
  expect(apply('http://2.2.2.2:1/', 13_000)).toBe('moved');
  expect(core.expireDevices(registry, 22_000).lost).toEqual([]);
  expect(core.expireDevices(registry, 23_000).lost).toHaveLength(1);
  expect(core.applySsdp(registry, { kind: 'gone', udn: 'u', target: '' }, 0).change?.type).toBe('lost');
});

test('description: addresses, nested devices, missing fields', () => {
  const xml = describe_('uuid:a', 'MediaServer', 'Dad & co', ['ContentDirectory']).replace(
    '</device>',
    `<deviceList><device><deviceType>urn:schemas-upnp-org:device:MediaRenderer:2</deviceType><UDN>uuid:b</UDN><serviceList><service><serviceType>urn:schemas-upnp-org:service:AVTransport:2</serviceType><controlURL>av</controlURL></service><service><serviceType>broken</serviceType></service></serviceList></device></deviceList></device>`
  );
  const [server, renderer] = core.parseDescription(xml, 'http://h:80/x/desc.xml');
  expect(server).toMatchObject({ udn: 'uuid:a', name: 'Dad & co' });
  expect(core.isServer(server!)).toBe(true);
  expect(core.isRenderer(renderer!)).toBe(true);
  expect(renderer!.name).toBe('uuid:b');
  expect(core.findService(renderer!, 'AVTransport')!.controlUrl).toBe('http://h/x/av');
  expect(core.parseDescription('<html>404</html>', 'http://h/')).toEqual([]);
});

test('soap: escaping, values and refusals', () => {
  expect(core.buildCall('urn:x', 'Do', { A: '<&"', B: true, C: 3 }).body).toContain('<A>&lt;&amp;&quot;</A><B>1</B><C>3</C>');
  expect(core.parseCall('<E><Body><DoResponse><R>&lt;a/&gt;</R><Q/></DoResponse></Body></E>', 'Do')).toEqual({ ok: true, values: { R: '<a/>', Q: '' } });
  expect(core.parseCall('<html/>', 'Do').ok).toBe(false);
});

test('didl: reads in order, writes what it can read back', () => {
  const items = core.parseDidl(
    '<DIDL-Lite><item id="1" parentID="0"><dc:title>שיר</dc:title><upnp:class>object.item.audioItem.musicTrack</upnp:class><upnp:albumArtURI>/art.jpg</upnp:albumArtURI><res protocolInfo="http-get:*:audio/mpeg:DLNA.ORG_OP=01" duration="0:03:05.500" size="99">a b.mp3</res></item><container id="2" parentID="0" childCount="7"><dc:title>Folder</dc:title></container></DIDL-Lite>',
    'http://h/d/'
  );
  expect(items.map((item) => item.kind)).toEqual(['audio', 'folder']);
  expect(items[0]).toMatchObject({ title: 'שיר', duration: 185.5, art: 'http://h/art.jpg' });
  expect(items[0]!.resources[0]).toMatchObject({ url: 'http://h/d/a%20b.mp3', mime: 'audio/mpeg', size: 99 });
  expect(items[1]!.count).toBe(7);
  const [again] = core.parseDidl(core.buildDidl({ url: 'http://h/x?a=1&b=2', title: 'A & <B>', mime: 'audio/mpeg' }));
  expect(again).toMatchObject({ title: 'A & <B>', kind: 'audio' });
  expect(again!.resources[0]!.url).toBe('http://h/x?a=1&b=2');
});

test('didl: subtitles', () => {
  const video = (inside: string, attrs = '') =>
    core.parseDidl(`<DIDL-Lite><item id="1"><upnp:class>object.item.videoItem</upnp:class>${inside}<res protocolInfo="http-get:*:video/mp4:*"${attrs}>http://h/a.mp4</res></item></DIDL-Lite>`, 'http://h/')[0]!;
  for (const item of [
    video('<res protocolInfo="http-get:*:text/srt:*">/a.srt</res>'),
    video('<res protocolInfo="http-get:*:*:*">/a.srt</res>'),
    video('<sec:CaptionInfoEx sec:type="srt">/a.srt</sec:CaptionInfoEx>'),
    video('', ' pv:subtitleFileUri="/a.srt"')
  ]) {
    expect(item.subtitles).toBe('http://h/a.srt');
    expect(item.resources.map((file) => file.mime)).toEqual(['video/mp4']);
  }
  expect(video('').subtitles).toBeUndefined();
  const text = core.parseDidl('<DIDL-Lite><item id="1"><res protocolInfo="http-get:*:text/plain:*">http://h/a.txt</res></item></DIDL-Lite>')[0]!;
  expect(text.resources).toHaveLength(1);
  expect(text.subtitles).toBeUndefined();

  const xml = core.buildDidl({ url: 'http://h/a.mp4', subtitles: 'http://h/כתוביות.srt?a=1&b=2' });
  expect(xml.split('http://h/כתוביות.srt?a=1&amp;b=2')).toHaveLength(5);
  expect(core.parseDidl(xml)[0]).toMatchObject({ kind: 'video', subtitles: new URL('http://h/כתוביות.srt?a=1&b=2').href });
  expect(core.buildDidl({ url: 'http://h/a.mp4', subtitles: 'http://h/a.vtt' })).toContain('http-get:*:text/vtt:*');
  expect(core.buildDidl({ url: 'http://h/a.mp4' })).not.toMatch(/sec:|pv:/);
});

test('media: picks what the player lists, else tries the first', () => {
  const resource = (mime: string) => ({ url: `http://h/${mime}`, protocolInfo: '', mime });
  const sink = core.parseSink('http-get:*:audio/mpeg:DLNA.ORG_PN=MP3\\,X,rtsp:*:video/mp4:*,http-get:*:image/*:*');
  expect(sink).toHaveLength(3);
  expect(core.pickResource([resource('audio/flac'), resource('audio/mp3')], sink)!.mime).toBe('audio/mp3');
  expect(core.pickResource([resource('video/mp4')], sink)!.mime).toBe('video/mp4');
  expect(core.accepts(sink, 'image/png')).toBe(true);
  expect(core.pickResource([], sink)).toBeUndefined();
  expect(core.mimeFromUrl('http://h/a.MP3?x=1')).toBe('audio/mpeg');
});

test('media: compares device IDs and distinguishes playable items', () => {
  expect(core.plainId('UUID:Ab-Cd')).toBe('ab-cd');
  expect(core.plainId('Ab-Cd')).toBe('ab-cd');
  const resources = [{ url: 'http://h/file', protocolInfo: '', mime: 'audio/mpeg' }];
  expect(core.isPlayable({ kind: 'audio', resources })).toBe(true);
  expect(core.isPlayable({ kind: 'video', resources })).toBe(true);
  expect(core.isPlayable({ kind: 'folder', resources })).toBe(false);
  expect(core.isPlayable({ kind: 'audio', resources: [] })).toBe(false);
});

test('time', () => {
  expect(core.parseTime('1:02:03.5')).toBe(3723.5);
  expect(core.parseTime('NOT_IMPLEMENTED')).toBeUndefined();
  expect(core.formatTime(3723)).toBe('1:02:03');
});
