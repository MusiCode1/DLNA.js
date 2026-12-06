import * as dgram from 'node:dgram';
import * as ping from 'ping';
import { buildMagicPacket } from './core';

/** שולח את הודעת ההדלקה. */
export function wake(mac: string, broadcast = '255.255.255.255', port = 9): Promise<void> {
  const packet = buildMagicPacket(mac);
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    const finish = (error?: Error | null) => {
      socket.close();
      if (error) reject(error);
      else resolve();
    };
    socket.once('error', finish);
    socket.bind(() => {
      socket.setBroadcast(true);
      socket.send(packet, port, broadcast, finish);
    });
  });
}

/** האם המכשיר עונה ברשת. */
export async function isAwake(ip: string, timeoutSeconds = 2): Promise<boolean> {
  return (await ping.promise.probe(ip, { timeout: timeoutSeconds })).alive;
}
