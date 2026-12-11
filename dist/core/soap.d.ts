export type SoapArgs = Record<string, string | number | boolean>;
export type SoapResult = {
    ok: true;
    values: Record<string, string>;
} | {
    ok: false;
    code?: number;
    message: string;
};
/** The HTTP request that invokes `action`. Argument order is kept, since some devices depend on it. */
export declare function buildCall(serviceType: string, action: string, args?: SoapArgs): {
    headers: Record<string, string>;
    body: string;
};
export declare function parseCall(xml: string, action: string): SoapResult;
//# sourceMappingURL=soap.d.ts.map