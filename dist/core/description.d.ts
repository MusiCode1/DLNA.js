export interface ServiceInfo {
    type: string;
    id: string;
    controlUrl: string;
    eventUrl?: string;
    descriptionUrl?: string;
}
export interface IconInfo {
    url: string;
    mime: string;
    width: number;
    height: number;
}
export interface DeviceInfo {
    udn: string;
    type: string;
    name: string;
    manufacturer?: string;
    model?: string;
    icons: IconInfo[];
    services: ServiceInfo[];
}
/** Every device in a description document: the main one first, then the ones nested in it. */
export declare function parseDescription(xml: string, location: string): DeviceInfo[];
/** Finds a service by short name, such as `AVTransport`. */
export declare function findService(device: DeviceInfo, name: string): ServiceInfo | undefined;
export declare const isRenderer: (device: DeviceInfo) => boolean;
export declare const isServer: (device: DeviceInfo) => boolean;
//# sourceMappingURL=description.d.ts.map