/** `0:03:25.500` to seconds. Values such as `NOT_IMPLEMENTED` are undefined. */
export function parseTime(value) {
    const match = /^(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)/.exec(value?.trim() ?? '');
    return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : undefined;
}
export function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const pad = (value) => String(value).padStart(2, '0');
    return `${Math.floor(total / 3600)}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}
//# sourceMappingURL=time.js.map