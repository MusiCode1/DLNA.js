import { findService, isRenderer, isServer, type DeviceInfo } from './core/description.js';
import { buildDidl, decodeName, parseDidl, type MediaItem, type MediaSource } from './core/didl.js';
import { mimeFromUrl, parseSink, pickResource, type ProtocolInfo } from './core/media.js';
import type { PlayerStatus } from './core/queue.js';
import { buildCall, parseCall, type SoapArgs } from './core/soap.js';
import { formatTime, parseTime } from './core/time.js';
import { DlnaError, RefusedError, UnsupportedError } from './errors.js';
import { Player } from './player.js';
import type { Ports } from './ports.js';

const TIMEOUT = 10_000;
const PAGE = 200;

export interface CallOptions {
  signal?: AbortSignal;
}

export interface PlaybackStatus {
  status: PlayerStatus;
  url?: string;
  /** Seconds. */
  position?: number;
  duration?: number;
}

/** What `play` accepts: an address, an item from `browse`, or an address with details. */
export type Playable = string | MediaItem | MediaSource;

export interface PreparedMedia extends MediaSource {
  protocolInfo?: string;
}

const STATES: Record<string, PlayerStatus> = {
  PLAYING: 'playing',
  PAUSED_PLAYBACK: 'paused',
  STOPPED: 'stopped',
  NO_MEDIA_PRESENT: 'stopped',
  TRANSITIONING: 'loading'
};

/** A device on the network. Playback methods work on players, and `browse` on media servers. */
export class Device {
  readonly id: string;
  readonly name: string;
  readonly address: string;
  readonly isRenderer: boolean;
  readonly isServer: boolean;
  #ports: Ports;
  #sink?: Promise<ProtocolInfo[] | null>;

  constructor(readonly info: DeviceInfo, readonly location: string, ports: Ports) {
    this.id = info.udn;
    this.name = info.name;
    this.address = new URL(location).hostname;
    this.isRenderer = isRenderer(info);
    this.isServer = isServer(info);
    this.#ports = ports;
  }

  /** Invokes any UPnP action, such as `call('AVTransport', 'Pause', { InstanceID: 0 })`. */
  async call(service: string, action: string, args: SoapArgs = {}, options: CallOptions = {}): Promise<Record<string, string>> {
    const found = findService(this.info, service);
    if (!found) throw new UnsupportedError(`${this.name} has no ${service} service`);
    const request = buildCall(found.type, action, args);
    const response = await this.#ports.http({ url: found.controlUrl, method: 'POST', ...request, signal: options.signal, timeout: TIMEOUT });
    const result = parseCall(response.text, action);
    if (!result.ok) throw new RefusedError(`${this.name} refused ${action}: ${result.message}`, result.code);
    return result.values;
  }

  /** Lists a folder, fetching large ones piece by piece. Without `folder`, the top level. */
  async *browse(folder: string | MediaItem = '0', options: CallOptions = {}): AsyncGenerator<MediaItem> {
    const id = typeof folder === 'string' ? folder : folder.id;
    for (let start = 0; ; ) {
      const page = await this.#browse(id, 'BrowseDirectChildren', start, PAGE, options);
      yield* page.items;
      start += page.returned;
      if (!page.returned || (page.total > 0 && start >= page.total) || (page.total === 0 && page.returned < PAGE)) return;
    }
  }

  /** Details of one item or folder, or undefined when it is gone. */
  async item(id: string, options: CallOptions = {}): Promise<MediaItem | undefined> {
    try {
      return (await this.#browse(id, 'BrowseMetadata', 0, 0, options)).items[0];
    } catch (error) {
      if (error instanceof RefusedError && error.code === 701) return undefined;
      throw error;
    }
  }

  async #browse(id: string, flag: string, start: number, count: number, options: CallOptions) {
    const values = await this.call(
      'ContentDirectory',
      'Browse',
      { ObjectID: id, BrowseFlag: flag, Filter: '*', StartingIndex: start, RequestedCount: count, SortCriteria: '' },
      options
    );
    const items = parseDidl(values.Result ?? '', this.location);
    return { items, returned: Number(values.NumberReturned) || items.length, total: Number(values.TotalMatches) || 0 };
  }

  /** Plays something now, replacing whatever is on. */
  async play(media: Playable, options: CallOptions = {}): Promise<void> {
    const ready = await this.prepare(media, options);
    const set = () => this.#transport('SetAVTransportURI', { CurrentURI: ready.url, CurrentURIMetaData: buildDidl(ready) }, options);
    try {
      await set();
    } catch (error) {
      // Some players only accept a new track once the old one has stopped.
      if (!(error instanceof RefusedError)) throw error;
      await this.#transport('Stop', {}, options).catch(() => {});
      await this.#ports.clock.sleep(500, options.signal);
      await set();
    }
    await this.#start(options);
  }

  /** Sets the track to play after the current one, where the player supports it. `null` removes it. */
  async setNext(media: Playable | null, options: CallOptions = {}): Promise<void> {
    const ready = media === null ? null : await this.prepare(media, options);
    await this.#transport('SetNextAVTransportURI', { NextURI: ready?.url ?? '', NextURIMetaData: ready ? buildDidl(ready) : '' }, options);
  }

  async pause(options?: CallOptions): Promise<void> {
    await this.#transport('Pause', {}, options);
  }

  async resume(options?: CallOptions): Promise<void> {
    await this.#transport('Play', { Speed: '1' }, options);
  }

  async stop(options?: CallOptions): Promise<void> {
    await this.#transport('Stop', {}, options);
  }

  /** Jumps to a point in the current track, in seconds. */
  async seek(seconds: number, options?: CallOptions): Promise<void> {
    await this.#transport('Seek', { Unit: 'REL_TIME', Target: formatTime(seconds) }, options);
  }

  async status(options?: CallOptions): Promise<PlaybackStatus> {
    const [transport, position] = await Promise.all([
      this.#transport('GetTransportInfo', {}, options),
      this.#transport('GetPositionInfo', {}, options)
    ]);
    return {
      status: STATES[transport.CurrentTransportState ?? ''] ?? 'unknown',
      url: position.TrackURI || undefined,
      position: parseTime(position.RelTime),
      duration: parseTime(position.TrackDuration) || undefined
    };
  }

  /** Reads the volume, 0 to 100. With `level`, sets it first. */
  async volume(level?: number, options?: CallOptions): Promise<number> {
    const args = { InstanceID: 0, Channel: 'Master' };
    if (level !== undefined) {
      const value = Math.round(Math.min(100, Math.max(0, level)));
      await this.call('RenderingControl', 'SetVolume', { ...args, DesiredVolume: value }, options);
      return value;
    }
    return Number((await this.call('RenderingControl', 'GetVolume', args, options)).CurrentVolume);
  }

  /** Reads whether the sound is off. With `on`, sets it first. */
  async mute(on?: boolean, options?: CallOptions): Promise<boolean> {
    const args = { InstanceID: 0, Channel: 'Master' };
    if (on !== undefined) {
      await this.call('RenderingControl', 'SetMute', { ...args, DesiredMute: on }, options);
      return on;
    }
    return /^(1|true|yes)$/i.test((await this.call('RenderingControl', 'GetMute', args, options)).CurrentMute ?? '');
  }

  /** A play queue for this device. Close it when done. */
  queue(): Player {
    if (!this.isRenderer) throw new UnsupportedError(`${this.name} cannot play media`);
    return new Player(this, this.#ports.clock);
  }

  /** Works out the address and format that `play` would use. */
  async prepare(media: Playable, options: CallOptions = {}): Promise<PreparedMedia> {
    if (typeof media === 'string') return { url: media, title: decodeName(media), mime: mimeFromUrl(media) };
    if (!('resources' in media)) return media;
    const resource = pickResource(media.resources, await this.#formats(options));
    if (!resource) throw new DlnaError(`"${media.title}" has nothing to play`);
    const { url, mime, protocolInfo } = resource;
    return { url, mime, protocolInfo, title: media.title, artist: media.artist, art: media.art, duration: resource.duration ?? media.duration, subtitles: media.subtitles };
  }

  #formats(options: CallOptions): Promise<ProtocolInfo[] | null> {
    return (this.#sink ??= this.call('ConnectionManager', 'GetProtocolInfo', {}, options).then(
      (values) => parseSink(values.Sink ?? ''),
      () => {
        this.#sink = undefined;
        return null;
      }
    ));
  }

  #transport(action: string, args: SoapArgs, options?: CallOptions) {
    return this.call('AVTransport', action, { InstanceID: 0, ...args }, options);
  }

  /** Right after a new address, some players need a moment before they agree to start. */
  async #start(options: CallOptions): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.resume(options);
      } catch (error) {
        if (!(error instanceof RefusedError) || error.code !== 701 || attempt === 5) throw error;
        await this.#ports.clock.sleep(600, options.signal);
        options.signal?.throwIfAborted();
      }
    }
  }
}
