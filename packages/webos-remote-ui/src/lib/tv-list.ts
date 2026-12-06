import { STORED_KEY } from 'lg-webos-remote';
import { resolveProxyPath } from './env';
import { normalizeMac } from './network';

export interface Tv {
  id: string;
  name: string;
  ip: string;
  mac?: string;
  /** הכתובת שאליה השרת שולח את פקודת ההדלקה. */
  wolBroadcast?: string;
  key?: string;
  /** נגן DLNA שאינו מסך LG: אפשר לנגן בו, אבל אין לו שלט. */
  dlnaOnly?: boolean;
}

const LAST_TV = 'webos-remote-ui:last-tv';
const PAIRED_KEYS = 'webos-remote-ui:paired-keys';
export const MANUAL_NAME = 'manual';

function read<T>(name: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(name) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function write(name: string, value: unknown) {
  try {
    localStorage.setItem(name, JSON.stringify(value));
  } catch {
    // בלי אחסון מקומי השלט עובד, רק לא זוכר את הבחירה.
  }
}

export interface TvList {
  tvs: Tv[];
  /** האם השרת יודע לנגן ב־DLNA. */
  music: boolean;
}

export async function fetchTvList(): Promise<TvList> {
  const response = await fetch(resolveProxyPath('/api/tvs'), { cache: 'no-store' });
  if (!response.ok) throw new Error(`tvs ${response.status}`);
  const { tvs, music } = (await response.json()) as { tvs: Array<Record<string, string> & { dlnaOnly?: boolean }>; music: boolean };
  return {
    music,
    tvs: tvs.map((item) => ({
      id: item.id,
      name: item.name,
      ip: item.ip,
      mac: item['mac-address'] ? normalizeMac(item['mac-address']) : undefined,
      wolBroadcast: item.wol_broadcast?.trim() || undefined,
      dlnaOnly: item.dlnaOnly
    }))
  };
}

export const loadLastTv = () => read<Tv>(LAST_TV);

/** מסך מהרשימה נשמר במזהה בלבד, כדי ששינוי בשרת ייכנס לתוקף. */
export function saveLastTv(tv: Tv) {
  write(LAST_TV, tv.id === MANUAL_NAME ? tv : { id: tv.id });
}

export const clearLastTv = () => write(LAST_TV, null);

type PairedKeys = Record<string, { listKey: string; key: string }>;

/** המפתחות של המסכים שברשימה נמצאים בשרת. כאן רק מפתח של מסך שהוזן ידנית. */
export function effectiveKey(tv: Tv): string | undefined {
  if (tv.id !== MANUAL_NAME) return undefined;
  const paired = read<PairedKeys>(PAIRED_KEYS)?.[tv.ip];
  return paired && paired.listKey === (tv.key ?? '') ? paired.key : tv.key;
}

export function savePairedKey(tv: Tv, key: string) {
  if (tv.id !== MANUAL_NAME || key === tv.key || key === STORED_KEY) return;
  write(PAIRED_KEYS, { ...read<PairedKeys>(PAIRED_KEYS), [tv.ip]: { listKey: tv.key ?? '', key } });
}
