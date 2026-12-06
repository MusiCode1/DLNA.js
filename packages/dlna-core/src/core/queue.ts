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

export type QueueEvent<T extends QueueTrack = QueueTrack> =
  | { type: 'load'; tracks: T[]; start?: number }
  | { type: 'add'; tracks: T[]; next?: boolean }
  | { type: 'remove'; key: number }
  | { type: 'move'; key: number; to: number }
  | { type: 'jump'; key: number }
  | { type: 'next' }
  | { type: 'previous' }
  | { type: 'stop' }
  | { type: 'clear' }
  /** The player refused to hold a next track. */
  | { type: 'armFailed' }
  /** The player refused to play the current track. */
  | { type: 'playFailed' }
  | { type: 'status'; status: PlayerStatus; url?: string; position?: number; duration?: number };

export type QueueCommand<T extends QueueTrack = QueueTrack> =
  | { type: 'play'; track: T }
  | { type: 'arm'; track: T }
  | { type: 'disarm' }
  | { type: 'stop' };

export interface QueueStep<T extends QueueTrack = QueueTrack> {
  state: QueueState<T>;
  commands: QueueCommand<T>[];
}

/** How close to the end a track must be for a stop to count as reaching it. */
const END_MARGIN = 10;

export function emptyQueue<T extends QueueTrack = QueueTrack>(canArm = true): QueueState<T> {
  return { entries: [], current: null, phase: 'idle', position: 0, armed: null, canArm, confirmed: false, nextKey: 1 };
}

const indexOf = (state: QueueState<any>, key: number | null) => state.entries.findIndex((entry) => entry.key === key);
const active = (state: QueueState<any>) => state.phase !== 'idle';

function sameUrl(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  try {
    return decodeURI(a) === decodeURI(b);
  } catch {
    return false;
  }
}

function idle<T extends QueueTrack>(state: QueueState<T>): QueueState<T> {
  return { ...state, phase: 'idle', position: 0, armed: null, confirmed: false };
}

function start<T extends QueueTrack>(state: QueueState<T>, index: number): QueueStep<T> {
  const entry = state.entries[index];
  if (!entry) return { state: idle(state), commands: [] };
  return {
    state: { ...state, current: entry.key, phase: 'starting', position: 0, duration: entry.track.duration, armed: null, confirmed: false },
    commands: [{ type: 'play', track: entry.track }]
  };
}

/** Makes the player's upcoming track match the queue. */
function arm<T extends QueueTrack>(state: QueueState<T>): QueueStep<T> {
  if (!state.canArm || (state.phase !== 'playing' && state.phase !== 'paused')) return { state, commands: [] };
  const next = state.entries[indexOf(state, state.current) + 1];
  if ((next?.key ?? null) === state.armed) return { state, commands: [] };
  return { state: { ...state, armed: next?.key ?? null }, commands: [next ? { type: 'arm', track: next.track } : { type: 'disarm' }] };
}

function enqueue<T extends QueueTrack>(state: QueueState<T>, tracks: T[], at: number): QueueState<T> {
  const added = tracks.map((track, offset) => ({ key: state.nextKey + offset, track }));
  return { ...state, entries: state.entries.toSpliced(at, 0, ...added), nextKey: state.nextKey + tracks.length };
}

function onStatus<T extends QueueTrack>(state: QueueState<T>, event: Extract<QueueEvent<T>, { type: 'status' }>): QueueStep<T> {
  if (!active(state)) return { state, commands: [] };
  const index = indexOf(state, state.current);
  const entry = state.entries[index];
  const armed = state.entries[indexOf(state, state.armed)];

  if (event.status === 'playing' || event.status === 'paused') {
    const isCurrent = sameUrl(event.url, entry?.track.url);
    const isArmed = !isCurrent && sameUrl(event.url, armed?.track.url);
    // Somebody started something else on this player; the queue lets go of it.
    if (state.confirmed && event.url && !isCurrent && !isArmed) return { state: idle(state), commands: [] };
    const moved = isArmed ? { ...state, current: armed!.key, armed: null, duration: armed!.track.duration } : state;
    return arm({
      ...moved,
      phase: event.status,
      position: event.position ?? 0,
      duration: event.duration || moved.duration,
      confirmed: moved.confirmed || isCurrent || isArmed
    });
  }

  if (event.status === 'stopped') {
    if (state.phase === 'starting') return { state, commands: [] };
    // A stop in the middle of a track came from the viewer, not from its end.
    const early = !!state.duration && state.position > 0 && state.position < state.duration - END_MARGIN;
    if (early || !entry) return { state: idle(state), commands: [] };
    return start(state, index + 1);
  }
  return { state, commands: [] };
}

export function stepQueue<T extends QueueTrack>(state: QueueState<T>, event: QueueEvent<T>): QueueStep<T> {
  const index = indexOf(state, state.current);
  switch (event.type) {
    case 'load': {
      const loaded = enqueue({ ...state, entries: [] }, event.tracks, 0);
      return start({ ...loaded, current: null }, event.start ?? 0);
    }
    case 'add':
      return arm(enqueue(state, event.tracks, event.next && index >= 0 ? index + 1 : state.entries.length));
    case 'remove': {
      const at = indexOf(state, event.key);
      if (at < 0) return { state, commands: [] };
      const rest = { ...state, entries: state.entries.toSpliced(at, 1) };
      if (event.key !== state.current) return arm(rest);
      if (!active(state)) return { state: { ...rest, current: null }, commands: [] };
      if (at < rest.entries.length) return start(rest, at);
      return { state: { ...idle(rest), current: null }, commands: [{ type: 'stop' }] };
    }
    case 'move': {
      const at = indexOf(state, event.key);
      if (at < 0) return { state, commands: [] };
      const entries = state.entries.toSpliced(at, 1);
      const to = Math.min(Math.max(event.to, 0), entries.length);
      return arm({ ...state, entries: entries.toSpliced(to, 0, state.entries[at]!) });
    }
    case 'jump': {
      const at = indexOf(state, event.key);
      return at < 0 ? { state, commands: [] } : start(state, at);
    }
    case 'next':
      return index + 1 < state.entries.length ? start(state, index + 1) : { state, commands: [] };
    case 'previous':
      return state.entries.length ? start(state, state.position > 5 ? Math.max(index, 0) : Math.max(index - 1, 0)) : { state, commands: [] };
    case 'stop':
      return { state: idle(state), commands: [{ type: 'stop' }] };
    case 'clear':
      return { state: { ...emptyQueue<T>(state.canArm), nextKey: state.nextKey }, commands: active(state) ? [{ type: 'stop' }] : [] };
    case 'armFailed':
      return { state: { ...state, armed: null, canArm: false }, commands: [] };
    case 'playFailed':
      return { state: idle(state), commands: [] };
    case 'status':
      return onStatus(state, event);
  }
}
