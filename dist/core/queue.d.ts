/**
 * A play queue as a pure state machine: `step(state, event)` returns the next state and what to tell the player.
 *
 * UPnP players hold at most one upcoming track, so only the next one is ever sent to them, and it is replaced
 * whenever the queue changes. Players that cannot hold one get the next track when the current one ends.
 */
export interface QueueTrack {
    url: string;
    title?: string;
    duration?: number;
}
export interface QueueEntry<T extends QueueTrack = QueueTrack> {
    key: number;
    track: T;
}
export type QueuePhase = 'idle' | 'starting' | 'playing' | 'paused';
export interface QueueState<T extends QueueTrack = QueueTrack> {
    entries: QueueEntry<T>[];
    /** Key of the current entry. */
    current: number | null;
    phase: QueuePhase;
    position: number;
    duration?: number;
    /** Key of the entry the player already holds as its next one. */
    armed: number | null;
    /** False once the player refused to hold a next track. */
    canArm: boolean;
    /** True once the player reported the current address exactly as it was sent. */
    confirmed: boolean;
    nextKey: number;
}
export type PlayerStatus = 'playing' | 'paused' | 'stopped' | 'loading' | 'unknown';
export type QueueEvent<T extends QueueTrack = QueueTrack> = {
    type: 'load';
    tracks: T[];
    start?: number;
} | {
    type: 'add';
    tracks: T[];
    next?: boolean;
} | {
    type: 'remove';
    key: number;
} | {
    type: 'move';
    key: number;
    to: number;
} | {
    type: 'jump';
    key: number;
} | {
    type: 'next';
} | {
    type: 'previous';
} | {
    type: 'stop';
} | {
    type: 'clear';
}
/** The player refused to hold a next track. */
 | {
    type: 'armFailed';
}
/** The player refused to play the current track. */
 | {
    type: 'playFailed';
} | {
    type: 'status';
    status: PlayerStatus;
    url?: string;
    position?: number;
    duration?: number;
};
export type QueueCommand<T extends QueueTrack = QueueTrack> = {
    type: 'play';
    track: T;
} | {
    type: 'arm';
    track: T;
} | {
    type: 'disarm';
} | {
    type: 'stop';
};
export interface QueueStep<T extends QueueTrack = QueueTrack> {
    state: QueueState<T>;
    commands: QueueCommand<T>[];
}
export declare function emptyQueue<T extends QueueTrack = QueueTrack>(canArm?: boolean): QueueState<T>;
export declare function stepQueue<T extends QueueTrack>(state: QueueState<T>, event: QueueEvent<T>): QueueStep<T>;
//# sourceMappingURL=queue.d.ts.map