import type { SsdpMessage } from './ssdp.js';
export interface RegistryEntry {
    udn: string;
    location: string;
    /** When the device stops counting as present, in the caller's milliseconds. */
    expires: number;
}
export type Registry = ReadonlyMap<string, RegistryEntry>;
export type RegistryChange = {
    type: 'found' | 'moved' | 'lost';
    entry: RegistryEntry;
};
/**
 * Applies one network message to the list of present devices.
 *
 * A device on several networks answers with a different address on each. The first one is kept while it is
 * valid; a new port or path on the same address means the device restarted, and replaces it.
 */
export declare function applySsdp(registry: Registry, message: SsdpMessage, now: number): {
    registry: Registry;
    change?: RegistryChange;
};
/** Drops devices that have not been heard from for too long. */
export declare function expireDevices(registry: Registry, now: number): {
    registry: Registry;
    lost: RegistryEntry[];
};
//# sourceMappingURL=registry.d.ts.map