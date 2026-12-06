import { child, childrenOf, findNode, parseXml, textOf, type XmlNode } from './xml.js';

export interface ServiceInfo {
  type: string;
  id: string;
  controlUrl: string;
  eventUrl?: string;
  descriptionUrl?: string;
}

export interface IconInfo {
  url: string;
  mime: string;
  width: number;
  height: number;
}

export interface DeviceInfo {
  udn: string;
  type: string;
  name: string;
  manufacturer?: string;
  model?: string;
  icons: IconInfo[];
  services: ServiceInfo[];
}

function resolve(base: string, value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value, base).href;
  } catch {
    return undefined;
  }
}

/** Every device in a description document: the main one first, then the ones nested in it. */
export function parseDescription(xml: string, location: string): DeviceInfo[] {
  const root = parseXml(xml);
  const base = resolve(location, textOf(root, 'URLBase')) ?? location;
  const devices: DeviceInfo[] = [];

  const visit = (node: XmlNode | undefined) => {
    if (!node) return;
    const udn = textOf(node, 'UDN');
    if (udn) {
      devices.push({
        udn,
        type: textOf(node, 'deviceType') ?? '',
        name: textOf(node, 'friendlyName') ?? udn,
        manufacturer: textOf(node, 'manufacturer'),
        model: textOf(node, 'modelName'),
        icons: childrenOf(child(node, 'iconList'), 'icon').flatMap((icon) => {
          const url = resolve(base, textOf(icon, 'url'));
          if (!url) return [];
          return [{ url, mime: textOf(icon, 'mimetype') ?? '', width: Number(textOf(icon, 'width') ?? 0), height: Number(textOf(icon, 'height') ?? 0) }];
        }),
        services: childrenOf(child(node, 'serviceList'), 'service').flatMap((service) => {
          const type = textOf(service, 'serviceType');
          const controlUrl = resolve(base, textOf(service, 'controlURL'));
          if (!type || !controlUrl) return [];
          return [{
            type,
            id: textOf(service, 'serviceId') ?? '',
            controlUrl,
            eventUrl: resolve(base, textOf(service, 'eventSubURL')),
            descriptionUrl: resolve(base, textOf(service, 'SCPDURL'))
          }];
        })
      });
    }
    childrenOf(child(node, 'deviceList'), 'device').forEach(visit);
  };
  visit(findNode(root, 'device'));
  return devices;
}

/** Finds a service by short name, such as `AVTransport`. */
export function findService(device: DeviceInfo, name: string): ServiceInfo | undefined {
  return device.services.find((service) => service.type === name || service.type.split(':').at(-2) === name);
}

export const isRenderer = (device: DeviceInfo) => /:MediaRenderer:\d/.test(device.type) && !!findService(device, 'AVTransport');
export const isServer = (device: DeviceInfo) => /:MediaServer:\d/.test(device.type) && !!findService(device, 'ContentDirectory');
