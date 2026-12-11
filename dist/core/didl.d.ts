import { type Resource } from './media.js';
export type ItemKind = 'folder' | 'audio' | 'video' | 'image' | 'other';
export interface MediaItem {
    id: string;
    parentId: string;
    title: string;
    kind: ItemKind;
    artist?: string;
    album?: string;
    /** Address of a picture: album art or a thumbnail. */
    art?: string;
    duration?: number;
    /** Number of things inside a folder, when the server says. */
    count?: number;
    /** Address of a subtitles file. */
    subtitles?: string;
    resources: Resource[];
}
/** Something to play that did not come from a media server. */
export interface MediaSource {
    url: string;
    title?: string;
    mime?: string;
    artist?: string;
    art?: string;
    duration?: number;
    /** Address of a subtitles file, usually `.srt`. */
    subtitles?: string;
}
/** Reads a folder listing, in the server's order. `base` resolves relative addresses. */
export declare function parseDidl(xml: string, base?: string): MediaItem[];
/** The metadata a player needs alongside an address. */
export declare function buildDidl(source: MediaSource & {
    protocolInfo?: string;
}): string;
/** A readable name for an address: its file name. */
export declare function decodeName(url: string): string;
//# sourceMappingURL=didl.d.ts.map