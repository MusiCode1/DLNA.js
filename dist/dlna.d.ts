import { type SearchResponse } from './core/ssdp.js';
import { Device } from './device.js';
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
    connect(location: string, options?: {
        id?: string;
        signal?: AbortSignal;
    }): Promise<Device>;
}
export declare function createDlna(ports: Ports): Dlna;
//# sourceMappingURL=dlna.d.ts.map