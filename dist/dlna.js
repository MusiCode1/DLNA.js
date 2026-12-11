import { parseDescription } from './core/description.js';
import { applySsdp, expireDevices } from './core/registry.js';
import { buildSearch, MEDIA_RENDERER, MEDIA_SERVER, parseSearchResponse, parseSsdp } from './core/ssdp.js';
import { Device } from './device.js';
import { DlnaError, UnreachableError } from './errors.js';
const DESCRIPTION_TIMEOUT = 5000;
export function createDlna(ports) {
    async function load(location, signal) {
        const response = await ports.http({ url: location, method: 'GET', timeout: DESCRIPTION_TIMEOUT, signal });
        if (response.status !== 200)
            throw new UnreachableError(`${location} answered ${response.status}`);
        return parseDescription(response.text, location).map((info) => new Device(info, location, ports));
    }
    async function watch(options = {}) {
        const stop = new AbortController();
        const devices = new Map();
        /** One description can hold several devices; it is fetched once. */
        const loading = new Map();
        let registry = new Map();
        function drop(id) {
            const device = devices.get(id);
            if (device && devices.delete(id))
                options.onLost?.(device);
        }
        async function add(entry) {
            let pending = loading.get(entry.location);
            if (!pending) {
                pending = load(entry.location, stop.signal);
                loading.set(entry.location, pending);
                void pending.catch(() => { }).then(() => loading.delete(entry.location));
            }
            try {
                const device = (await pending).find((item) => item.id === entry.udn);
                // It may have left or moved while its description was loading.
                if (stop.signal.aborted || registry.get(entry.udn)?.location !== entry.location)
                    return;
                drop(entry.udn);
                if (!device || !(options.all || device.isRenderer || device.isServer))
                    return;
                devices.set(device.id, device);
                options.onFound?.(device);
            }
            catch (error) {
                if (stop.signal.aborted)
                    return;
                // Forgotten, so that its next announcement tries again.
                if (registry.get(entry.udn)?.location === entry.location) {
                    registry = new Map([...registry].filter(([udn]) => udn !== entry.udn));
                    drop(entry.udn);
                }
                options.onError?.(error);
            }
        }
        const session = await ports.udp.open({
            interfaces: options.interfaces,
            onMessage(text) {
                if (stop.signal.aborted)
                    return;
                const message = parseSsdp(text);
                if (!message)
                    return;
                const step = applySsdp(registry, message, ports.clock.now());
                registry = step.registry;
                if (step.change?.type === 'lost')
                    drop(step.change.entry.udn);
                else if (step.change)
                    void add(step.change.entry);
            }
        });
        const targets = options.all ? ['ssdp:all'] : [MEDIA_RENDERER, MEDIA_SERVER];
        async function search() {
            // Twice, since UDP loses messages.
            for (let round = 0; round < 2 && !stop.signal.aborted; round++) {
                if (round)
                    await ports.clock.sleep(400, stop.signal);
                for (const target of targets)
                    if (!stop.signal.aborted)
                        await session.send(buildSearch(target));
            }
        }
        void (async () => {
            while (!stop.signal.aborted) {
                await search();
                await ports.clock.sleep(options.interval ?? 30_000, stop.signal);
                const expired = expireDevices(registry, ports.clock.now());
                registry = expired.registry;
                for (const entry of expired.lost)
                    drop(entry.udn);
            }
        })();
        return {
            devices,
            search,
            async close() {
                if (stop.signal.aborted)
                    return;
                stop.abort();
                await session.close();
            }
        };
    }
    async function* discover(options = {}) {
        const found = [];
        const seen = new Set();
        let wake = () => { };
        let finished = false;
        const done = new AbortController();
        const finish = () => {
            finished = true;
            done.abort();
            wake();
        };
        const watcher = await watch({
            interfaces: options.interfaces,
            all: options.all,
            interval: 2000,
            onFound(device) {
                if (seen.has(device.id))
                    return;
                seen.add(device.id);
                found.push(device);
                wake();
            }
        });
        options.signal?.addEventListener('abort', finish, { once: true });
        if (options.signal?.aborted)
            finish();
        void ports.clock.sleep(options.timeout ?? 5000, done.signal).then(finish);
        try {
            while (true) {
                const device = found.shift();
                if (device)
                    yield device;
                else if (finished)
                    return;
                else
                    await new Promise((resolve) => (wake = resolve));
            }
        }
        finally {
            finish();
            options.signal?.removeEventListener('abort', finish);
            await watcher.close();
        }
    }
    async function search(target, options = {}) {
        const { interfaces, signal, timeout = 5000 } = options;
        if (signal?.aborted)
            return [];
        const responses = [];
        const session = await ports.udp.open({
            interfaces,
            onMessage(text) {
                if (signal?.aborted)
                    return;
                const response = parseSearchResponse(text, target);
                if (response)
                    responses.push(response);
            }
        });
        try {
            if (!signal?.aborted) {
                await session.send(buildSearch(target));
                await ports.clock.sleep(timeout, signal);
            }
            return responses.slice();
        }
        finally {
            await session.close();
        }
    }
    return {
        discover,
        search,
        watch,
        async connect(location, options = {}) {
            const devices = await load(location, options.signal);
            const device = options.id ? devices.find((item) => item.id === options.id) : (devices.find((item) => item.isRenderer || item.isServer) ?? devices[0]);
            if (!device)
                throw new DlnaError(`No device at ${location}`);
            return device;
        }
    };
}
//# sourceMappingURL=dlna.js.map