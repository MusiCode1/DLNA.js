function host(location) {
    try {
        return new URL(location).hostname;
    }
    catch {
        return location;
    }
}
/**
 * Applies one network message to the list of present devices.
 *
 * A device on several networks answers with a different address on each. The first one is kept while it is
 * valid; a new port or path on the same address means the device restarted, and replaces it.
 */
export function applySsdp(registry, message, now) {
    const old = registry.get(message.udn);
    if (message.kind === 'gone') {
        if (!old)
            return { registry };
        const next = new Map(registry);
        next.delete(message.udn);
        return { registry: next, change: { type: 'lost', entry: old } };
    }
    const entry = { udn: message.udn, location: message.location, expires: now + message.maxAge * 1000 };
    const otherNetwork = old && old.expires > now && host(old.location) !== host(message.location);
    if (otherNetwork)
        return { registry };
    const next = new Map(registry).set(message.udn, entry);
    if (!old)
        return { registry: next, change: { type: 'found', entry } };
    if (old.location !== entry.location)
        return { registry: next, change: { type: 'moved', entry } };
    return { registry: next };
}
/** Drops devices that have not been heard from for too long. */
export function expireDevices(registry, now) {
    const lost = [...registry.values()].filter((entry) => entry.expires <= now);
    if (!lost.length)
        return { registry, lost };
    return { registry: new Map([...registry].filter(([, entry]) => entry.expires > now)), lost };
}
//# sourceMappingURL=registry.js.map