# From 0.1 to 0.2

Version 0.2 replaces the API. It needs Node.js 22.12 or later, and both `import` and `require` work.

| 0.1 | 0.2 |
|---|---|
| `new ActiveDeviceManager(options)` with `devicefound` / `devicelost` | `watch({ onFound, onLost })` |
| `discoverSsdpDevicesIterable(options)` | `discover(options)` |
| `processUpnpDeviceFromUrl(url)` | `connect(url)` |
| `device.friendlyName`, `device.UDN`, `device.remoteAddress` | `device.name`, `device.id`, `device.address` |
| `serviceList.get('AVTransport').actionList.get('Play').invoke(args)` | `device.call('AVTransport', 'Play', args)` |
| `SetAVTransportURI` + `createSingleItemDidlLiteXml` + `Play` | `device.play(url)` |
| `new ContentDirectoryService(service).browse(...)` | `device.browse(folder)` |
| `sendUpnpCommand(url, type, action, args)` | `buildCall` / `parseCall` from `dlna.js/core` |
| `setLogger(console)` | Removed. Failures are thrown, or passed to `onError` |
| `DiscoveryDetailLevel` | Removed |
| `device.macAddress` | Removed |
