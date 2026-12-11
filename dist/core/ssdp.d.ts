export declare const SSDP_ADDRESS = "239.255.255.250";
export declare const SSDP_PORT = 1900;
export declare const MEDIA_RENDERER = "urn:schemas-upnp-org:device:MediaRenderer:1";
export declare const MEDIA_SERVER = "urn:schemas-upnp-org:device:MediaServer:1";
export type SsdpMessage = {
    kind: 'alive';
    udn: string;
    location: string;
    maxAge: number;
    target: string;
} | {
    kind: 'gone';
    udn: string;
    target: string;
};
export interface SearchResponse {
    udn: string;
    location: string;
    headers: Record<string, string>;
}
/** The search request to send to `SSDP_ADDRESS:SSDP_PORT`. `mx` is how many seconds devices may spread their answers over. */
export declare function buildSearch(target: string, mx?: number): string;
/** Reads a search answer or an announcement. Anything else, including other people's searches, is null. */
export declare function parseSsdp(text: string): (SsdpMessage & {
    headers: Record<string, string>;
}) | null;
/** Reads a search response for the requested target. Announcements are ignored. */
export declare function parseSearchResponse(text: string, target: string): SearchResponse | null;
//# sourceMappingURL=ssdp.d.ts.map