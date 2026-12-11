export declare const discover: (options?: import("./dlna.js").DiscoverOptions) => AsyncGenerator<import("./device.js").Device>;
export declare const search: (target: string, options?: import("./dlna.js").SearchOptions) => Promise<import("./core/ssdp.js").SearchResponse[]>;
export declare const watch: (options?: import("./dlna.js").WatchOptions) => Promise<import("./dlna.js").Watcher>;
export declare const connect: (location: string, options?: {
    id?: string;
    signal?: AbortSignal;
}) => Promise<import("./device.js").Device>;
export { createDlna, type DiscoverOptions, type Dlna, type SearchOptions, type Watcher, type WatchOptions } from './dlna.js';
export { Device, type CallOptions, type Playable, type PlaybackStatus, type PreparedMedia } from './device.js';
export { Player } from './player.js';
export { DlnaError, RefusedError, UnreachableError, UnsupportedError } from './errors.js';
export { nodePorts } from './node/ports.js';
export type { ClockPort, HttpPort, HttpRequest, Ports, UdpPort, UdpSession } from './ports.js';
export { isPlayable, plainId } from './core/media.js';
export type { SearchResponse } from './core/ssdp.js';
export type { DeviceInfo, IconInfo, ItemKind, MediaItem, MediaSource, PlayerStatus, QueueEntry, QueuePhase, QueueState, Resource, ServiceInfo, SoapArgs } from './core/index.js';
//# sourceMappingURL=index.d.ts.map