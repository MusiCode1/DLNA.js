import { parseDescription } from './core/description.js';
import { applySsdp, expireDevices, type Registry, type RegistryEntry } from './core/registry.js';
import { buildSearch, MEDIA_RENDERER, MEDIA_SERVER, parseSearchResponse, parseSsdp, type SearchResponse } from './core/ssdp.js';
import { Device } from './device.js';
import { DlnaError, UnreachableError } from './errors.js';
import type { Ports } from './ports.js';

export interface DiscoverOptions {
  /** How long to look, in milliseconds. Default 5000. */
  timeout?: number;
  /** Look only on these local addresses, such as `['192.168.1.50']`. Default: all networks. */
  interfaces?: string[];
  /** Also report devices that are neither players nor media servers. */
  all?: boolean;
  signal?: AbortSignal;
}

export type SearchOptions = Pick<DiscoverOptions, 'timeout' | 'interfaces' | 'signal'>;

export interface WatchOptions {
  interfaces?: string[];
  all?: boolean;
  /** How often to search again, in milliseconds. Default 30000. */
  interval?: number;
  onFound?: (device: Device) => void;
  onLost?: (device: Device) => void;
  /** A device announced itself but its details could not be read. */
  onError?: (error: unknown) => void;
}

export interface Watcher {
  /** The devices present now, by id. */
  readonly devices: ReadonlyMap<string, Device>;
  /** Searches now, without waiting for the next round. */
  search(): Promise<void>;
  close(): Promise<void>;
}

export interface Dlna {
  /** Finds devices, each as soon as it answers. */
  discover(options?: DiscoverOptions): AsyncGenerator<Device>;
  /** Sends one SSDP search and returns the raw answers received before timeout or cancellation. */
  search(target: string, options?: SearchOptions): Promise<SearchResponse[]>;
  /** Keeps following which devices are present. */
  watch(options?: WatchOptions): Promise<Watcher>;
  /** Opens a device whose description address is already known. */
  connect(location: string, options?: { id?: string; signal?: AbortSignal }): Promise<Device>;
}

const DESCRIPTION_TIMEOUT = 5000;

export function createDlna(ports: Ports): Dlna {
  async function load(location: string, signal?: AbortSignal): Promise<Device[]> {
    const response = await ports.http({ url: location, method: 'GET', timeout: DESCRIPTION_TIMEOUT, signal });
    if (response.status !== 200) throw new UnreachableError(`${location} answered ${response.status}`);
    return parseDescription(response.text, location).map((info) => new Device(info, location, ports));
  }

  async function watch(options: WatchOptions = {}): Promise<Watcher> {
    const stop = new AbortController();
    const devices = new Map<string, Device>();
    /** One description can hold several devices; it is fetched once. */
    const loading = new Map<string, Promise<Device[]>>();
    let registry: Registry = new Map();

    function drop(id: string) {
      const device = devices.get(id);
      if (device && devices.delete(id)) options.onLost?.(device);
    }

    async function add(entry: RegistryEntry) {
      let pending = loading.get(entry.location);
      if (!pending) {
        pending = load(entry.location, stop.signal);
        loading.set(entry.location, pending);
        void pending.catch(() => {}).then(() => loading.delete(entry.location));
      }
      try {
        const device = (await pending).find((item) => item.id === entry.udn);
        // It may have left or moved while its description was loading.
        if (stop.signal.aborted || registry.get(entry.udn)?.location !== entry.location) return;
        drop(entry.udn);
        if (!device || !(options.all || device.isRenderer || device.isServer)) return;
        devices.set(device.id, device);
        options.onFound?.(device);
      } catch (error) {
        if (stop.signal.aborted) return;
        // Forgotten, so that its next announcement tries again.
        if (registry.get(entry.udn)?.location === entry.location) {
          registry = new Map([...registry].filter(([udn]) => udn !== entry.udn));
          drop(entry.udn);
        }
        options.onError?.(error);
      }
    }

    const session = await ports.udp.open({
      interfaces: options.interfaces,
      onMessage(text) {
        if (stop.signal.aborted) return;
        const message = parseSsdp(text);
        if (!message) return;
        const step = applySsdp(registry, message, ports.clock.now());
        registry = step.registry;
        if (step.change?.type === 'lost') drop(step.change.entry.udn);
        else if (step.change) void add(step.change.entry);
      }
    });

    const targets = options.all ? ['ssdp:all'] : [MEDIA_RENDERER, MEDIA_SERVER];
    async function search() {
      // Twice, since UDP loses messages.
      for (let round = 0; round < 2 && !stop.signal.aborted; round++) {
        if (round) await ports.clock.sleep(400, stop.signal);
        for (const target of targets) if (!stop.signal.aborted) await session.send(buildSearch(target));
      }
    }

    void (async () => {
      while (!stop.signal.aborted) {
        await search();
        await ports.clock.sleep(options.interval ?? 30_000, stop.signal);
        const expired = expireDevices(registry, ports.clock.now());
        registry = expired.registry;
        for (const entry of expired.lost) drop(entry.udn);
      }
    })();

    return {
      devices,
      search,
      async close() {
        if (stop.signal.aborted) return;
        stop.abort();
        await session.close();
      }
    };
  }

  async function* discover(options: DiscoverOptions = {}): AsyncGenerator<Device> {
    const found: Device[] = [];
    const seen = new Set<string>();
    let wake = () => {};
    let finished = false;
    const done = new AbortController();
    const finish = () => {
      finished = true;
      done.abort();
      wake();
    };
    const watcher = await watch({
      interfaces: options.interfaces,
      all: options.all,
      interval: 2000,
      onFound(device) {
        if (seen.has(device.id)) return;
        seen.add(device.id);
        found.push(device);
        wake();
      }
    });
    options.signal?.addEventListener('abort', finish, { once: true });
    if (options.signal?.aborted) finish();
    void ports.clock.sleep(options.timeout ?? 5000, done.signal).then(finish);
    try {
      while (true) {
        const device = found.shift();
        if (device) yield device;
        else if (finished) return;
        else await new Promise<void>((resolve) => (wake = resolve));
      }
    } finally {
      finish();
      options.signal?.removeEventListener('abort', finish);
      await watcher.close();
    }
  }

  async function search(target: string, options: SearchOptions = {}): Promise<SearchResponse[]> {
    const { interfaces, signal, timeout = 5000 } = options;
    if (signal?.aborted) return [];

    const responses: SearchResponse[] = [];
    const session = await ports.udp.open({
      interfaces,
      onMessage(text) {
        if (signal?.aborted) return;
        const response = parseSearchResponse(text, target);
        if (response) responses.push(response);
      }
    });
    try {
      if (!signal?.aborted) {
        await session.send(buildSearch(target));
        await ports.clock.sleep(timeout, signal);
      }
      return responses.slice();
    } finally {
      await session.close();
    }
  }

  return {
    discover,
    search,
    watch,
    async connect(location, options = {}) {
      const devices = await load(location, options.signal);
      const device = options.id ? devices.find((item) => item.id === options.id) : (devices.find((item) => item.isRenderer || item.isServer) ?? devices[0]);
      if (!device) throw new DlnaError(`No device at ${location}`);
      return device;
    }
  };
}
