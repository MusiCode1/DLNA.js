/** How close to the end a track must be for a stop to count as reaching it. */
const END_MARGIN = 10;
export function emptyQueue(canArm = true) {
    return { entries: [], current: null, phase: 'idle', position: 0, armed: null, canArm, confirmed: false, nextKey: 1 };
}
const indexOf = (state, key) => state.entries.findIndex((entry) => entry.key === key);
const active = (state) => state.phase !== 'idle';
function sameUrl(a, b) {
    if (!a || !b)
        return false;
    if (a === b)
        return true;
    try {
        return decodeURI(a) === decodeURI(b);
    }
    catch {
        return false;
    }
}
function idle(state) {
    return { ...state, phase: 'idle', position: 0, armed: null, confirmed: false };
}
function start(state, index) {
    const entry = state.entries[index];
    if (!entry)
        return { state: idle(state), commands: [] };
    return {
        state: { ...state, current: entry.key, phase: 'starting', position: 0, duration: entry.track.duration, armed: null, confirmed: false },
        commands: [{ type: 'play', track: entry.track }]
    };
}
/** Makes the player's upcoming track match the queue. */
function arm(state) {
    if (!state.canArm || (state.phase !== 'playing' && state.phase !== 'paused'))
        return { state, commands: [] };
    const next = state.entries[indexOf(state, state.current) + 1];
    if ((next?.key ?? null) === state.armed)
        return { state, commands: [] };
    return { state: { ...state, armed: next?.key ?? null }, commands: [next ? { type: 'arm', track: next.track } : { type: 'disarm' }] };
}
function enqueue(state, tracks, at) {
    const added = tracks.map((track, offset) => ({ key: state.nextKey + offset, track }));
    return { ...state, entries: state.entries.toSpliced(at, 0, ...added), nextKey: state.nextKey + tracks.length };
}
function onStatus(state, event) {
    if (!active(state))
        return { state, commands: [] };
    const index = indexOf(state, state.current);
    const entry = state.entries[index];
    const armed = state.entries[indexOf(state, state.armed)];
    if (event.status === 'playing' || event.status === 'paused') {
        const isCurrent = sameUrl(event.url, entry?.track.url);
        const isArmed = !isCurrent && sameUrl(event.url, armed?.track.url);
        // Somebody started something else on this player; the queue lets go of it.
        if (state.confirmed && event.url && !isCurrent && !isArmed)
            return { state: idle(state), commands: [] };
        const moved = isArmed ? { ...state, current: armed.key, armed: null, duration: armed.track.duration } : state;
        return arm({
            ...moved,
            phase: event.status,
            position: event.position ?? 0,
            duration: event.duration || moved.duration,
            confirmed: moved.confirmed || isCurrent || isArmed
        });
    }
    if (event.status === 'stopped') {
        if (state.phase === 'starting')
            return { state, commands: [] };
        // A stop in the middle of a track came from the viewer, not from its end.
        const early = !!state.duration && state.position > 0 && state.position < state.duration - END_MARGIN;
        if (early || !entry)
            return { state: idle(state), commands: [] };
        return start(state, index + 1);
    }
    return { state, commands: [] };
}
export function stepQueue(state, event) {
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
            if (at < 0)
                return { state, commands: [] };
            const rest = { ...state, entries: state.entries.toSpliced(at, 1) };
            if (event.key !== state.current)
                return arm(rest);
            if (!active(state))
                return { state: { ...rest, current: null }, commands: [] };
            if (at < rest.entries.length)
                return start(rest, at);
            return { state: { ...idle(rest), current: null }, commands: [{ type: 'stop' }] };
        }
        case 'move': {
            const at = indexOf(state, event.key);
            if (at < 0)
                return { state, commands: [] };
            const entries = state.entries.toSpliced(at, 1);
            const to = Math.min(Math.max(event.to, 0), entries.length);
            return arm({ ...state, entries: entries.toSpliced(to, 0, state.entries[at]) });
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
            return { state: { ...emptyQueue(state.canArm), nextKey: state.nextKey }, commands: active(state) ? [{ type: 'stop' }] : [] };
        case 'armFailed':
            return { state: { ...state, armed: null, canArm: false }, commands: [] };
        case 'playFailed':
            return { state: idle(state), commands: [] };
        case 'status':
            return onStatus(state, event);
    }
}
//# sourceMappingURL=queue.js.map