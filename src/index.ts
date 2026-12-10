import { createDlna } from './dlna.js';
import { nodePorts } from './node/ports.js';

const dlna = createDlna(nodePorts);

export const discover = dlna.discover;
export const search = dlna.search;
export const watch = dlna.watch;
export const connect = dlna.connect;

export { createDlna, type DiscoverOptions, type Dlna, type SearchOptions, type Watcher, type WatchOptions } from './dlna.js';
export { Device, type CallOptions, type Playable, type PlaybackStatus, type PreparedMedia } from './device.js';
export { Player } from './player.js';
export { DlnaError, RefusedError, UnreachableError, UnsupportedError } from './errors.js';
export { nodePorts } from './node/ports.js';
export type { ClockPort, HttpPort, HttpRequest, Ports, UdpPort, UdpSession } from './ports.js';
export { isPlayable, plainId } from './core/media.js';
export type { SearchResponse } from './core/ssdp.js';
export type { DeviceInfo, IconInfo, ItemKind, MediaItem, MediaSource, PlayerStatus, QueueEntry, QueuePhase, QueueState, Resource, ServiceInfo, SoapArgs } from './core/index.js';
