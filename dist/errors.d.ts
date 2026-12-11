export declare class DlnaError extends Error {
    name: string;
}
/** The device could not be reached, or did not answer in time. */
export declare class UnreachableError extends DlnaError {
    name: string;
}
/** The device answered, and refused. `code` is the UPnP error code, when it gave one. */
export declare class RefusedError extends DlnaError {
    readonly code?: number | undefined;
    name: string;
    constructor(message: string, code?: number | undefined);
}
/** The device does not offer this at all. */
export declare class UnsupportedError extends DlnaError {
    name: string;
}
//# sourceMappingURL=errors.d.ts.map