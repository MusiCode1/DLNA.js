import type { MediaItem } from './didl.js';
export interface Resource {
    url: string;
    protocolInfo: string;
    mime: string;
    size?: number;
    duration?: number;
    resolution?: string;
}
/** Normalizes a device ID for comparison, with or without the UUID prefix. */
export declare const plainId: (id: string) => string;
/** Whether the media item has an audio or video resource to play. */
export declare const isPlayable: (item: Pick<MediaItem, "kind" | "resources">) => boolean;
/** Guesses the type of a file from its address. */
export declare function mimeFromUrl(url: string): string | undefined;
export interface ProtocolInfo {
    protocol: string;
    mime: string;
}
export declare function parseProtocolInfo(value: string): ProtocolInfo;
/** Reads a device's list of playable formats. Commas inside a format are escaped with a backslash. */
export declare function parseSink(value: string): ProtocolInfo[];
export declare function accepts(sink: ProtocolInfo[], mime: string): boolean;
/**
 * Picks the version of a file to play: the first one the device lists, else the first one it could fetch.
 * Devices often leave formats they do play out of their list, so an unlisted format is still tried.
 */
export declare function pickResource(resources: Resource[], sink: ProtocolInfo[] | null): Resource | undefined;
//# sourceMappingURL=media.d.ts.map