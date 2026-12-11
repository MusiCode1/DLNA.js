export class DlnaError extends Error {
    name = 'DlnaError';
}
/** The device could not be reached, or did not answer in time. */
export class UnreachableError extends DlnaError {
    name = 'UnreachableError';
}
/** The device answered, and refused. `code` is the UPnP error code, when it gave one. */
export class RefusedError extends DlnaError {
    code;
    name = 'RefusedError';
    constructor(message, code) {
        super(message);
        this.code = code;
    }
}
/** The device does not offer this at all. */
export class UnsupportedError extends DlnaError {
    name = 'UnsupportedError';
}
//# sourceMappingURL=errors.js.map