export class DlnaError extends Error {
  override name = 'DlnaError';
}

/** The device could not be reached, or did not answer in time. */
export class UnreachableError extends DlnaError {
  override name = 'UnreachableError';
}

/** The device answered, and refused. `code` is the UPnP error code, when it gave one. */
export class RefusedError extends DlnaError {
  override name = 'RefusedError';
  constructor(message: string, readonly code?: number) {
    super(message);
  }
}

/** The device does not offer this at all. */
export class UnsupportedError extends DlnaError {
  override name = 'UnsupportedError';
}
