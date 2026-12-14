import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { SSDP_ADDRESS, SSDP_PORT } from '../core/ssdp.js';
import { DlnaError, UnreachableError } from '../errors.js';
function localAddresses(only) {
    const all = Object.values(networkInterfaces()).flatMap((list) => (list ?? []).filter((item) => item.family === 'IPv4' && !item.internal).map((item) => item.address));
    return only?.length ? all.filter((address) => only.includes(address)) : all;
}
function bind(socket, port, address) {
    return new Promise((resolve, reject) => {
        let bound = false;
        socket.on('error', (err) => {
            // A network that goes away later must not take the process down with it.
            if (!bound)
                reject(err);
        });
        socket.bind(port, address, () => {
            bound = true;
            resolve();
        });
    });
}
export const nodeUdp = {
    async open({ interfaces, onMessage }) {
        const addresses = localAddresses(interfaces);
        if (!addresses.length)
            throw new DlnaError(interfaces?.length ? `No local network matches ${interfaces.join(', ')}` : 'No local network found');
        const receive = (data) => onMessage(data.toString('utf8'));
        // One socket per network: with a single one, the system picks a network and it is often the wrong one.
        const senders = [];
        for (const address of addresses) {
            const socket = createSocket('udp4');
            try {
                await bind(socket, 0, address);
                socket.setMulticastInterface(address);
                socket.setMulticastTTL(4);
                socket.on('message', receive);
                senders.push(socket);
            }
            catch {
                socket.close();
            }
        }
        if (!senders.length)
            throw new DlnaError('Could not open a network socket for discovery');
        // Announcements arrive on the shared SSDP port. Searching works without it.
        let listener = createSocket({ type: 'udp4', reuseAddr: true });
        try {
            await bind(listener, SSDP_PORT, '0.0.0.0');
            for (const address of addresses) {
                try {
                    listener.addMembership(SSDP_ADDRESS, address);
                }
                catch {
                    // Some virtual networks do not support multicast.
                }
            }
            listener.on('message', receive);
        }
        catch {
            listener.close();
            listener = undefined;
        }
        return {
            async send(text) {
                await Promise.all(senders.map((socket) => new Promise((resolve) => socket.send(text, SSDP_PORT, SSDP_ADDRESS, () => resolve()))));
            },
            async close() {
                await Promise.all([...senders, ...(listener ? [listener] : [])].map((socket) => new Promise((resolve) => socket.close(() => resolve()))));
            }
        };
    }
};
export const nodeHttp = async ({ url, method, headers, body, signal, timeout }) => {
    const limit = AbortSignal.timeout(timeout);
    try {
        const response = await fetch(url, { method, headers, body, signal: signal ? AbortSignal.any([signal, limit]) : limit });
        return { status: response.status, text: await response.text() };
    }
    catch (error) {
        signal?.throwIfAborted();
        throw new UnreachableError(limit.aborted ? `No answer from ${url}` : `Could not reach ${url}`, { cause: error });
    }
};
export const nodeClock = {
    now: () => Date.now(),
    sleep: (ms, signal) => new Promise((resolve) => {
        if (signal?.aborted)
            return resolve();
        const done = () => {
            clearTimeout(timer);
            signal?.removeEventListener('abort', done);
            resolve();
        };
        const timer = setTimeout(done, ms);
        signal?.addEventListener('abort', done, { once: true });
    })
};
export const nodePorts = { udp: nodeUdp, http: nodeHttp, clock: nodeClock };
//# sourceMappingURL=ports.js.map