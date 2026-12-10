import type { MediaItem } from './didl.js';

export interface Resource {
  url: string;
  protocolInfo: string;
  mime: string;
  size?: number;
  duration?: number;
  resolution?: string;
}

/** Normalizes a device ID for comparison, with or without the UUID prefix. */
export const plainId = (id: string) => id.replace(/^uuid:/i, '').toLowerCase();

/** Whether the media item has an audio or video resource to play. */
export const isPlayable = (item: Pick<MediaItem, 'kind' | 'resources'>) =>
  (item.kind === 'audio' || item.kind === 'video') && item.resources.length > 0;

const TYPES: Record<string, string> = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg', wav: 'audio/wav', wma: 'audio/x-ms-wma',
  mp4: 'video/mp4', m4v: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm', avi: 'video/x-msvideo', mov: 'video/quicktime',
  mpg: 'video/mpeg', mpeg: 'video/mpeg', ts: 'video/mp2t', wmv: 'video/x-ms-wmv',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp'
};

/** Guesses the type of a file from its address. */
export function mimeFromUrl(url: string): string | undefined {
  const path = url.split(/[?#]/)[0]!;
  return TYPES[/\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? ''];
}

export interface ProtocolInfo {
  protocol: string;
  mime: string;
}

export function parseProtocolInfo(value: string): ProtocolInfo {
  const [protocol = '', , mime = ''] = value.split(':');
  return { protocol: protocol.trim().toLowerCase(), mime: mime.split(';')[0]!.trim().toLowerCase() };
}

/** Reads a device's list of playable formats. Commas inside a format are escaped with a backslash. */
export function parseSink(value: string): ProtocolInfo[] {
  return value
    .split(/(?<!\\),/)
    .filter((item) => item.includes(':'))
    .map(parseProtocolInfo);
}

const same = (mime: string) => mime.replace('/x-', '/').replace('audio/mp3', 'audio/mpeg').replace('audio/m4a', 'audio/mp4');

export function accepts(sink: ProtocolInfo[], mime: string): boolean {
  return sink.some((item) => {
    if (item.protocol !== 'http-get' && item.protocol !== '*') return false;
    if (item.mime === '*' || item.mime === '*/*' || item.mime === '') return true;
    return same(item.mime) === same(mime) || (item.mime.endsWith('/*') && mime.startsWith(item.mime.slice(0, -1)));
  });
}

/**
 * Picks the version of a file to play: the first one the device lists, else the first one it could fetch.
 * Devices often leave formats they do play out of their list, so an unlisted format is still tried.
 */
export function pickResource(resources: Resource[], sink: ProtocolInfo[] | null): Resource | undefined {
  const fetchable = resources.filter((item) => /^https?:/i.test(item.url));
  return (sink?.length ? fetchable.find((item) => accepts(sink, item.mime)) : undefined) ?? fetchable[0];
}
