# Walkthrough — dlna.js

## 2026-12-14

### SSDP listener startup in 0.4.1

- Bind the IPv4 SSDP listener explicitly to `0.0.0.0`. This keeps it on all IPv4 interfaces and lets the bind callback run in scriptc 0.5.2.

## 2026-12-10

### SSDP target search in 0.4.0

- Added `search` to the default and injected clients. It sends an SSDP search and returns the matching responses with their original header values and uppercase header names.
- Added `plainId` and `isPlayable` to the pure media API and to the package entry point.
- Covered response parsing, single-send behavior, interface forwarding, timeout, cancellation, and the media helpers with value and fake-port tests.
