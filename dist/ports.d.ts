/** Everything the library needs from the outside world. Replace any of these to run it elsewhere, or in tests. */
export interface Ports {
    udp: UdpPort;
    http: HttpPort;
    clock: ClockPort;
}
export interface UdpPort {
    /** Starts listening. `interfaces` limits discovery to these local addresses. */
    open(options: {
        interfaces?: string[];
        onMessage: (text: string) => void;
    }): Promise<UdpSession>;
}
export interface UdpSession {
    /** Sends to the SSDP multicast address, on every network. */
    send(text: string): Promise<void>;
    close(): Promise<void>;
}
export type HttpPort = (request: HttpRequest) => Promise<{
    status: number;
    text: string;
}>;
export interface HttpRequest {
    url: string;
    method: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
    timeout: number;
}
export interface ClockPort {
    now(): number;
    /** Resolves after `ms`, or right away once `signal` aborts. */
    sleep(ms: number, signal?: AbortSignal): Promise<void>;
}
//# sourceMappingURL=ports.d.ts.map