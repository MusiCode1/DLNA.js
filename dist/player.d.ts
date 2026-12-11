import { type QueueState } from './core/queue.js';
import type { Device, Playable, PreparedMedia } from './device.js';
import type { ClockPort } from './ports.js';
/** Plays a list of tracks on one device. */
export declare class Player {
    #private;
    readonly device: Device;
    private clock;
    constructor(device: Device, clock: ClockPort);
    get state(): QueueState<PreparedMedia>;
    /** Calls `listener` on every change, and with an error when a command failed. Returns a function that stops it. */
    subscribe(listener: (state: QueueState<PreparedMedia>, error?: unknown) => void): () => void;
    /** Replaces the queue and starts playing. */
    play(media: Playable[], start?: number): Promise<void>;
    /** Adds to the end of the queue, or right after the current track. */
    add(media: Playable[], options?: {
        next?: boolean;
    }): Promise<void>;
    remove: (key: number) => Promise<void>;
    move: (key: number, to: number) => Promise<void>;
    jump: (key: number) => Promise<void>;
    next: () => Promise<void>;
    previous: () => Promise<void>;
    stop: () => Promise<void>;
    clear: () => Promise<void>;
    pause: () => Promise<void>;
    resume: () => Promise<void>;
    seek: (seconds: number) => Promise<void>;
    /** Stops following the device. What is playing keeps playing. */
    close(): void;
}
//# sourceMappingURL=player.d.ts.map