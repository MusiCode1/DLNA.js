import { rename } from 'node:fs/promises';

/** רשומת מסך אחת, לשלט, להדלקה ול־DLNA. */
export interface Tv {
  name: string;
  ip: string;
  'mac-address'?: string;
  wol_broadcast?: string;
  'client-key'?: string;
  udn?: string;
}

export type PublicTv = Pick<Tv, 'name' | 'ip' | 'mac-address' | 'wol_broadcast'> & { dlnaOnly?: boolean };

/** בלי מפתח החיבור, שנשאר בשרת. */
export function publicTv({ name, ip, 'mac-address': mac, wol_broadcast }: Tv): PublicTv {
  return { name, ip, 'mac-address': mac, wol_broadcast };
}

export function parseTvs(value: unknown): Tv[] {
  if (!Array.isArray(value)) throw new Error('קובץ המסכים צריך להכיל רשימה.');
  return value.map((item, index) => {
    if (typeof item?.name !== 'string' || typeof item?.ip !== 'string') throw new Error(`במסך מספר ${index + 1} חסר name או ip.`);
    return { ...item, name: item.name.trim(), ip: item.ip.trim() };
  });
}

/** כתובת IPv4 ברשת פנימית. */
export function isPrivateIp(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) return false;
  const [a, b] = parts.map(Number) as [number, number];
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

export interface TvStore {
  all(): Tv[];
  saveKey(ip: string, key: string): Promise<void>;
}

export async function openTvs(path: string): Promise<TvStore> {
  const file = Bun.file(path);
  let tvs = (await file.exists()) ? parseTvs(await file.json()) : [];
  if (!tvs.length) console.warn(`אין מסכים בקובץ ${path}`);
  let writing: Promise<void> = Promise.resolve();
  return {
    all: () => tvs,
    saveKey(ip, key) {
      const tv = tvs.find((item) => item.ip === ip);
      if (!tv || tv['client-key'] === key) return writing;
      tvs = tvs.map((item) => (item === tv ? { ...item, 'client-key': key } : item));
      const text = JSON.stringify(tvs, null, 2);
      writing = writing.catch(() => {}).then(async () => {
        await Bun.write(`${path}.new`, text);
        await rename(`${path}.new`, path);
      });
      return writing;
    }
  };
}
