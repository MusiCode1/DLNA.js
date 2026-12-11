import { type DeviceInfo } from './core/description.js';
import { type MediaItem, type MediaSource } from './core/didl.js';
import type { PlayerStatus } from './core/queue.js';
import { type SoapArgs } from './core/soap.js';
import { Player } from './player.js';
import type { Ports } from './ports.js';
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
/** A device on the network. Playback methods work on players, and `browse` on media servers. */
export declare class Device {
    #private;
    readonly info: DeviceInfo;
    readonly location: string;
    readonly id: string;
    readonly name: string;
    readonly address: string;
    readonly isRenderer: boolean;
    readonly isServer: boolean;
    constructor(info: DeviceInfo, location: string, ports: Ports);
    /** Invokes any UPnP action, such as `call('AVTransport', 'Pause', { InstanceID: 0 })`. */
    call(service: string, action: string, args?: SoapArgs, options?: CallOptions): Promise<Record<string, string>>;
    /** Lists a folder, fetching large ones piece by piece. Without `folder`, the top level. */
    browse(folder?: string | MediaItem, options?: CallOptions): AsyncGenerator<MediaItem>;
    /** Details of one item or folder, or undefined when it is gone. */
    item(id: string, options?: CallOptions): Promise<MediaItem | undefined>;
    /** Plays something now, replacing whatever is on. */
    play(media: Playable, options?: CallOptions): Promise<void>;
    /** Sets the track to play after the current one, where the player supports it. `null` removes it. */
    setNext(media: Playable | null, options?: CallOptions): Promise<void>;
    pause(options?: CallOptions): Promise<void>;
    resume(options?: CallOptions): Promise<void>;
    stop(options?: CallOptions): Promise<void>;
    /** Jumps to a point in the current track, in seconds. */
    seek(seconds: number, options?: CallOptions): Promise<void>;
    status(options?: CallOptions): Promise<PlaybackStatus>;
    /** Reads the volume, 0 to 100. With `level`, sets it first. */
    volume(level?: number, options?: CallOptions): Promise<number>;
    /** Reads whether the sound is off. With `on`, sets it first. */
    mute(on?: boolean, options?: CallOptions): Promise<boolean>;
    /** A play queue for this device. Close it when done. */
    queue(): Player;
    /** Works out the address and format that `play` would use. */
    prepare(media: Playable, options?: CallOptions): Promise<PreparedMedia>;
}
//# sourceMappingURL=device.d.ts.map