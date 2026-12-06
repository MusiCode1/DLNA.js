export { buildMagicPacket } from './core';
export { isAwake, wake } from './node';

// הממשק הישן, עד שהשרתים הישנים יוחלפו.
export {
  sendWakeOnLan,
  checkPing,
  checkPingWithRetries,
  wakeDeviceAndVerify
} from './wol_script';

export type { WolCallback } from './wol_script';