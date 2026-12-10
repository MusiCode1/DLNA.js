export const SSDP_ADDRESS = '239.255.255.250';
export const SSDP_PORT = 1900;

export const MEDIA_RENDERER = 'urn:schemas-upnp-org:device:MediaRenderer:1';
export const MEDIA_SERVER = 'urn:schemas-upnp-org:device:MediaServer:1';

export type SsdpMessage =
  | { kind: 'alive'; udn: string; location: string; maxAge: number; target: string }
  | { kind: 'gone'; udn: string; target: string };

export interface SearchResponse {
  udn: string;
  location: string;
  headers: Record<string, string>;
}

const SEARCH_OK = /^HTTP\/1\.\d 200(?:\s|$)/i;

/** The search request to send to `SSDP_ADDRESS:SSDP_PORT`. `mx` is how many seconds devices may spread their answers over. */
export function buildSearch(target: string, mx = 2): string {
  return [
    'M-SEARCH * HTTP/1.1',
    `HOST: ${SSDP_ADDRESS}:${SSDP_PORT}`,
    'MAN: "ssdp:discover"',
    `MX: ${mx}`,
    `ST: ${target}`,
    '',
    ''
  ].join('\r\n');
}

/** Reads a search answer or an announcement. Anything else, including other people's searches, is null. */
export function parseSsdp(text: string): (SsdpMessage & { headers: Record<string, string> }) | null {
  const [first = '', ...lines] = text.split(/\r?\n/);
  const headers: Record<string, string> = {};
  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon > 0) headers[line.slice(0, colon).trim().toUpperCase()] = line.slice(colon + 1).trim();
  }
  const answer = SEARCH_OK.test(first);
  const notify = /^NOTIFY /i.test(first);
  if (!answer && !notify) return null;

  const udn = /^uuid:[^:]+/i.exec(headers.USN ?? '')?.[0];
  if (!udn) return null;
  const target = headers.ST ?? headers.NT ?? '';
  if (notify && headers.NTS === 'ssdp:byebye') return { kind: 'gone', udn, target, headers };
  if (!headers.LOCATION) return null;
  const maxAge = Number(/max-age\s*=\s*(\d+)/i.exec(headers['CACHE-CONTROL'] ?? '')?.[1] ?? 1800);
  return { kind: 'alive', udn, location: headers.LOCATION, maxAge, target, headers };
}

/** Reads a search response for the requested target. Announcements are ignored. */
export function parseSearchResponse(text: string, target: string): SearchResponse | null {
  if (!SEARCH_OK.test(text)) return null;
  const message = parseSsdp(text);
  if (message?.kind !== 'alive') return null;
  const responseTarget = message.headers.ST?.toLowerCase();
  const requestedTarget = target.toLowerCase();
  if (!responseTarget || (requestedTarget !== 'ssdp:all' && responseTarget !== requestedTarget)) return null;
  const { udn, location, headers } = message;
  return { udn, location, headers };
}
