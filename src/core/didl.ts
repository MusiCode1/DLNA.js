import { parseProtocolInfo, mimeFromUrl, type Resource } from './media.js';
import { parseTime, formatTime } from './time.js';
import { childrenOf, escapeXml, findNode, parseXml, textOf } from './xml.js';

export type ItemKind = 'folder' | 'audio' | 'video' | 'image' | 'other';

export interface MediaItem {
  id: string;
  parentId: string;
  title: string;
  kind: ItemKind;
  artist?: string;
  album?: string;
  /** Address of a picture: album art or a thumbnail. */
  art?: string;
  duration?: number;
  /** Number of things inside a folder, when the server says. */
  count?: number;
  /** Address of a subtitles file. */
  subtitles?: string;
  resources: Resource[];
}

/** Something to play that did not come from a media server. */
export interface MediaSource {
  url: string;
  title?: string;
  mime?: string;
  artist?: string;
  art?: string;
  duration?: number;
  /** Address of a subtitles file, usually `.srt`. */
  subtitles?: string;
}

const SUBTITLE_FILE = /\.(srt|vtt|smi|sub|ssa|ass)$/i;
const subtitleType = (url: string) => SUBTITLE_FILE.exec(url.split(/[?#]/)[0]!)?.[1]?.toLowerCase();
const isSubtitles = ({ url, mime }: Resource) =>
  /^(text|smi)\/|subrip|ttml/.test(mime) || (!/^(audio|video|image)\//.test(mime) && subtitleType(url) !== undefined);

function kindOf(upnpClass: string, mime: string | undefined): ItemKind {
  const value = `${upnpClass} ${mime ?? ''}`.toLowerCase();
  if (/audioitem| audio\//.test(value)) return 'audio';
  if (/videoitem| video\//.test(value)) return 'video';
  if (/imageitem| image\//.test(value)) return 'image';
  return 'other';
}

const numberOf = (value: string | undefined) => (value !== undefined && /^\d+$/.test(value) ? Number(value) : undefined);

/** Reads a folder listing, in the server's order. `base` resolves relative addresses. */
export function parseDidl(xml: string, base?: string): MediaItem[] {
  const absolute = (value: string | undefined) => {
    if (!value) return undefined;
    try {
      return new URL(value, base).href;
    } catch {
      return undefined;
    }
  };
  const root = findNode(parseXml(xml), 'DIDL-Lite');
  return (root?.children ?? []).flatMap((node): MediaItem[] => {
    if (node.name !== 'item' && node.name !== 'container') return [];
    const nodes = childrenOf(node, 'res');
    const files = nodes.flatMap((res): Resource[] => {
      const url = absolute(res.text.trim());
      if (!url) return [];
      const protocolInfo = res.attrs.protocolInfo ?? '';
      return [{
        url,
        protocolInfo,
        mime: parseProtocolInfo(protocolInfo).mime.replace(/^\*$/, '') || mimeFromUrl(url) || '',
        size: numberOf(res.attrs.size),
        duration: parseTime(res.attrs.duration),
        resolution: res.attrs.resolution
      }];
    });
    const media = files.filter((file) => !isSubtitles(file));
    const kind = node.name === 'container' ? 'folder' : kindOf(textOf(node, 'class') ?? '', media[0]?.mime);
    const playable = kind === 'audio' || kind === 'video';
    // Servers have several ways to list subtitles: as another file, on the file itself, or beside it.
    const subtitles = playable
      ? files.find(isSubtitles)?.url ??
        absolute(textOf(node, 'CaptionInfoEx') ?? textOf(node, 'CaptionInfo') ?? nodes.find((res) => res.attrs.subtitleFileUri)?.attrs.subtitleFileUri)
      : undefined;
    const resources = playable ? media : files;
    return [{
      id: node.attrs.id ?? '',
      parentId: node.attrs.parentID ?? '',
      title: textOf(node, 'title') ?? '',
      kind,
      artist: textOf(node, 'artist') ?? textOf(node, 'creator'),
      album: textOf(node, 'album'),
      art: absolute(textOf(node, 'albumArtURI')),
      duration: resources.find((item) => item.duration !== undefined)?.duration,
      count: numberOf(node.attrs.childCount),
      subtitles,
      resources
    }];
  });
}

const CLASSES: Record<string, string> = {
  audio: 'object.item.audioItem.musicTrack',
  video: 'object.item.videoItem',
  image: 'object.item.imageItem.photo'
};

/** The metadata a player needs alongside an address. */
export function buildDidl(source: MediaSource & { protocolInfo?: string }): string {
  const mime = source.mime || mimeFromUrl(source.url) || 'video/mp4';
  const tag = (name: string, value: string | undefined) => (value ? `<${name}>${escapeXml(value)}</${name}>` : '');
  const duration = source.duration === undefined ? '' : ` duration="${formatTime(source.duration)}"`;
  const { subtitles } = source;
  const type = (subtitles && subtitleType(subtitles)) || 'srt';
  const link = escapeXml(subtitles ?? '');
  // Each maker reads subtitles from a different place, so they are written in all of them.
  const spaces = subtitles ? ' xmlns:sec="http://www.sec.co.kr/" xmlns:pv="http://www.pv.com/pvns/"' : '';
  const onFile = subtitles ? ` pv:subtitleFileType="${type.toUpperCase()}" pv:subtitleFileUri="${link}"` : '';
  const beside = subtitles
    ? `<res protocolInfo="http-get:*:${type === 'smi' ? 'smi/caption' : `text/${type}`}:*">${link}</res>` +
      `<sec:CaptionInfoEx sec:type="${type}">${link}</sec:CaptionInfoEx><sec:CaptionInfo sec:type="${type}">${link}</sec:CaptionInfo>`
    : '';
  return (
    '<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"' + spaces + '>' +
    '<item id="1" parentID="0" restricted="1">' +
    tag('dc:title', source.title || decodeName(source.url)) +
    tag('upnp:artist', source.artist) +
    tag('upnp:albumArtURI', source.art) +
    tag('upnp:class', CLASSES[mime.split('/')[0]!] ?? 'object.item') +
    `<res protocolInfo="${escapeXml(source.protocolInfo || `http-get:*:${mime}:*`)}"${duration}${onFile}>${escapeXml(source.url)}</res>` +
    beside +
    '</item></DIDL-Lite>'
  );
}

/** A readable name for an address: its file name. */
export function decodeName(url: string): string {
  const name = url.split(/[?#]/)[0]!.split('/').at(-1) ?? '';
  try {
    return decodeURIComponent(name) || url;
  } catch {
    return name || url;
  }
}
