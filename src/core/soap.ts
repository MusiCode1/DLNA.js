import { child, escapeXml, findNode, parseXml, textOf } from './xml.js';

export type SoapArgs = Record<string, string | number | boolean>;
export type SoapResult =
  | { ok: true; values: Record<string, string> }
  | { ok: false; code?: number; message: string };

/** The HTTP request that invokes `action`. Argument order is kept, since some devices depend on it. */
export function buildCall(serviceType: string, action: string, args: SoapArgs = {}): { headers: Record<string, string>; body: string } {
  const fields = Object.entries(args)
    .map(([name, value]) => `<${name}>${escapeXml(typeof value === 'boolean' ? Number(value) : value)}</${name}>`)
    .join('');
  return {
    headers: { 'Content-Type': 'text/xml; charset="utf-8"', SOAPAction: `"${serviceType}#${action}"` },
    body:
      '<?xml version="1.0" encoding="utf-8"?>' +
      '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
      `<s:Body><u:${action} xmlns:u="${escapeXml(serviceType)}">${fields}</u:${action}></s:Body></s:Envelope>`
  };
}

export function parseCall(xml: string, action: string): SoapResult {
  const body = findNode(parseXml(xml), 'Body');
  const fault = child(body, 'Fault');
  if (fault) {
    const error = findNode(fault, 'UPnPError');
    const code = Number(textOf(error, 'errorCode'));
    return {
      ok: false,
      code: Number.isInteger(code) && code > 0 ? code : undefined,
      message: textOf(error, 'errorDescription') ?? textOf(fault, 'faultstring') ?? 'Unknown error'
    };
  }
  const response = child(body, `${action}Response`);
  if (!response) return { ok: false, message: `The device did not answer ${action}` };
  return { ok: true, values: Object.fromEntries(response.children.map((node) => [node.name, node.text])) };
}
