import { normalizeMac } from './network';

export interface Tv {
  name: string;
  ip: string;
  mac?: string;
  /** הכתובת שאליה השרת שולח את פקודת ההדלקה. */
  wolBroadcast?: string;
  key?: string;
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

export async function fetchTvList(): Promise<Tv[]> {
  const response = await fetch('./tv-list.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`tv-list ${response.status}`);
  const items = (await response.json()) as Array<Record<string, string>>;
  return items.map((item) => ({
    name: item.name,
    ip: item.ip.trim(),
    mac: item['mac-address'] ? normalizeMac(item['mac-address']) : undefined,
    wolBroadcast: item['wol_broadcast']?.trim() || undefined,
    key: item['client-key'] ?? item['secert-key']
  }));
}

export const loadLastTv = () => read<Tv>(LAST_TV);

/** מסך מהרשימה נשמר בשם בלבד, כדי שמפתח שהתעדכן בשרת ייכנס לתוקף. */
export function saveLastTv(tv: Tv) {
  write(LAST_TV, tv.name === MANUAL_NAME ? tv : { name: tv.name });
}

export const clearLastTv = () => write(LAST_TV, null);

type PairedKeys = Record<string, { listKey: string; key: string }>;

/** מפתח שהתקבל באישור על המסך גובר רק כל עוד המפתח שברשימה לא השתנה. */
export function effectiveKey(tv: Tv): string | undefined {
  const paired = read<PairedKeys>(PAIRED_KEYS)?.[tv.ip];
  return paired && paired.listKey === (tv.key ?? '') ? paired.key : tv.key;
}

export function savePairedKey(tv: Tv, key: string) {
  if (key === tv.key) return;
  write(PAIRED_KEYS, { ...read<PairedKeys>(PAIRED_KEYS), [tv.ip]: { listKey: tv.key ?? '', key } });
}
