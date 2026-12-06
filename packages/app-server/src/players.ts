import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { DlnaError, type Device, type MediaItem, type Player, type Watcher } from 'dlna.js';
import { initialPlay, isRunning, playOnTv, type PlayState } from 'scenarios';
import { findDevice, isPlayable, plainId } from './media.ts';
import type { Tv } from './tvs.ts';
import { waitAwake, type Power } from './wol.ts';

const WAKE_TIMEOUT = 60_000;
const FIND_TIMEOUT = 45_000;

/** מסך אחד: מה מתנגן בו ומה קורה בדרך לשם. */
class Session {
  play: PlayState = initialPlay;
  player?: Player;
  error?: string;
  #stop?: AbortController;
  #listeners = new Set<() => void>();

  constructor(readonly tv: Tv, private watcher: Watcher, private power: Power | null) {}

  view() {
    const state = this.player?.state;
    return {
      stage: this.play.stage,
      failure: this.play.failure,
      error: this.error,
      phase: state?.phase ?? 'idle',
      current: state?.current ?? null,
      position: state?.position ?? 0,
      duration: state?.duration,
      entries: state?.entries.map(({ key, track }) => ({ key, title: track.title, artist: track.artist, art: track.art, duration: track.duration })) ?? []
    };
  }

  subscribe(listener: () => void) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #changed() {
    for (const listener of this.#listeners) listener();
  }

  renderer(): Device | undefined {
    if (this.tv.udn) return findDevice(this.watcher, this.tv.udn);
    return [...this.watcher.devices.values()].find((device) => device.isRenderer && device.address === this.tv.ip);
  }

  cancel() {
    this.#stop?.abort();
  }

  /** מנגן, ומדליק את המסך קודם אם צריך. */
  async start(items: MediaItem[], first: number): Promise<PlayState> {
    this.cancel();
    const stop = (this.#stop = new AbortController());
    this.error = undefined;
    const { tv, power } = this;
    const mac = tv['mac-address'];
    let device: Device | undefined;
    return playOnTv(
      {
        canWake: !!power && !!mac,
        run: async (effect, signal) => {
          switch (effect) {
            case 'check':
              return !power || !mac || waitAwake(power, tv.ip, 2000, signal);
            case 'wake':
              await power!.wake(mac!, tv.wol_broadcast);
              return waitAwake(power!, tv.ip, WAKE_TIMEOUT, signal);
            case 'find':
              return !!(device = await this.#find(signal));
            case 'play':
              try {
                const player = this.#playerFor(device!);
                await player.play(items, first);
                // בוטל בזמן שהניגון התחיל.
                if (signal.aborted) await player.stop();
                return true;
              } catch (error) {
                this.error = error instanceof Error ? error.message : String(error);
                return false;
              }
          }
        }
      },
      stop.signal,
      (state) => {
        if (this.#stop !== stop) return;
        this.play = state;
        this.#changed();
      }
    );
  }

  /** מסך שנדלק עכשיו מופיע ברשימה לפני שהוא מוכן, ולכן בודקים שהוא עונה. */
  async #find(signal: AbortSignal): Promise<Device | undefined> {
    const end = Date.now() + FIND_TIMEOUT;
    for (let round = 0; !signal.aborted; round++) {
      const device = this.renderer();
      if (device && (await device.status({ signal }).then(() => true, () => false))) return device;
      if (Date.now() >= end) return undefined;
      if (round % 5 === 0) void this.watcher.search().catch(() => {});
      await Bun.sleep(1000);
    }
  }

  #playerFor(device: Device): Player {
    if (this.player?.device === device) return this.player;
    this.player?.close();
    this.player = device.queue();
    this.player.subscribe((_, error) => {
      this.error = error ? (error instanceof Error ? error.message : String(error)) : undefined;
      this.#changed();
    });
    return this.player;
  }
}

export function createPlayers(tvs: () => Tv[], watcher: Watcher, power: Power | null) {
  const sessions = new Map<string, Session>();

  /** המסכים שברשימה, ואחריהם מכשירי DLNA שאינם ברשימה. */
  function targets(): { tv: Tv; dlnaOnly: boolean }[] {
    const listed = tvs();
    const others = [...watcher.devices.values()]
      .filter((device) => device.isRenderer && !listed.some((tv) => tv.ip === device.address || (tv.udn && plainId(tv.udn) === plainId(device.id))))
      .map((device) => ({ tv: { name: device.name, ip: device.address, udn: device.id }, dlnaOnly: true }));
    return [...listed.map((tv) => ({ tv, dlnaOnly: false })), ...others];
  }

  const idOf = (tv: Tv) => (tvs().includes(tv) ? tv.name : (tv.udn ?? tv.name));

  function session(id: string): Session | undefined {
    const tv = targets().find((item) => idOf(item.tv) === id)?.tv;
    const old = sessions.get(id);
    if (!tv) return old;
    if (old && old.tv.ip === tv.ip && old.tv.udn === tv.udn) return old;
    old?.cancel();
    old?.player?.close();
    const created = new Session(tv, watcher, power);
    sessions.set(id, created);
    return created;
  }

  return { session, targets, idOf };
}

export type Players = ReturnType<typeof createPlayers>;

export async function listPlayable(watcher: Watcher, serverId: string, folder: string): Promise<MediaItem[]> {
  const server = findDevice(watcher, serverId);
  if (!server?.isServer) throw new DlnaError('שרת המדיה לא זמין כרגע.');
  return (await Array.fromAsync(server.browse(folder))).filter(isPlayable);
}

export function playerRoutes(players: Players, watcher: Watcher) {
  return new Hono()
    .get('/api/players/:id/events', (c) => {
      const session = players.session(c.req.param('id'));
      if (!session) return c.json({ error: 'המסך לא נמצא.' }, 404);
      c.header('X-Accel-Buffering', 'no');
      return streamSSE(c, async (stream) => {
        let wake = () => {};
        let dirty = true;
        const off = session.subscribe(() => {
          dirty = true;
          wake();
        });
        stream.onAbort(() => {
          off();
          wake();
        });
        while (!stream.aborted) {
          // שורה ריקה מדי פעם, כדי שהחיבור לא ייסגר בדרך.
          if (dirty) {
            dirty = false;
            await stream.writeSSE({ data: JSON.stringify(session.view()) });
          } else await stream.write(': \n\n');
          if (dirty) continue;
          let timer: ReturnType<typeof setTimeout> | undefined;
          await new Promise<void>((resolve) => {
            wake = resolve;
            timer = setTimeout(resolve, 20_000);
          });
          clearTimeout(timer);
        }
        off();
      });
    })
    .post('/api/players/:id', async (c) => {
      const session = players.session(c.req.param('id'));
      if (!session) return c.json({ error: 'המסך לא נמצא.' }, 404);
      const body = await c.req.json().catch(() => ({}));
      const { player } = session;
      const fail = (error: string, status: 400 | 404 | 409 | 500 = 400) => c.json({ error }, status);
      const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
      try {
        switch (body.action) {
          case 'play':
          case 'add': {
            const items = await listPlayable(watcher, String(body.server), String(body.folder));
            const index = body.item === undefined ? 0 : items.findIndex((item) => item.id === body.item);
            if (index < 0 || !items.length) return fail('אין כאן מה לנגן.', 404);
            if (body.action === 'add' && player && (player.state.phase !== 'idle' || isRunning(session.play))) {
              await player.add(body.item === undefined ? items : [items[index]!], { next: body.next === true });
            } else {
              const chosen = body.action === 'add' && body.item !== undefined ? [items[index]!] : items;
              // ההתקדמות נשלחת באירועים, כי הדלקה יכולה לקחת דקה.
              void session.start(chosen, chosen.length === 1 ? 0 : index);
            }
            return c.json({ ok: true });
          }
          case 'cancel':
            session.cancel();
            return c.json({ ok: true });
        }
        if (!player) return fail('לא מתנגן כלום.', 409);
        switch (body.action) {
          case 'pause':
          case 'resume':
          case 'stop':
          case 'next':
          case 'previous':
          case 'clear':
            await player[body.action as 'pause']();
            break;
          case 'seek':
            if (!number(body.seconds)) return fail('חסר זמן.');
            await player.seek(body.seconds);
            break;
          case 'jump':
          case 'remove':
            if (!number(body.key)) return fail('חסר שיר.');
            await player[body.action as 'jump'](body.key);
            break;
          case 'move':
            if (!number(body.key) || !number(body.to)) return fail('חסר מיקום.');
            await player.move(body.key, body.to);
            break;
          default:
            return fail('פעולה לא מוכרת.');
        }
        return c.json({ ok: true });
      } catch (error) {
        if (!(error instanceof DlnaError)) throw error;
        return fail(error.message, 500);
      }
    });
}
