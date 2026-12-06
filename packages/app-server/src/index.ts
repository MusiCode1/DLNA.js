import { resolve } from 'node:path';
import { watch } from 'dlna.js';
import { isAwake, wake } from 'wake-on-lan';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { openTvs } from './tvs.ts';
import { websocket } from './webos.ts';

const config = readConfig(process.env, resolve(import.meta.dir, '../../..'));
const tvs = await openTvs(config.tvsFile);

const watcher = config.modules.has('dlna')
  ? await watch({
      interfaces: config.interfaces,
      onFound: (device) => console.log(`+ ${device.name} (${device.address})`),
      onLost: (device) => console.log(`- ${device.name} (${device.address})`),
      onError: (error) => console.warn(String(error))
    }).catch((error) => {
      // תקלה ב־DLNA לא משביתה את השלט.
      console.error('DLNA לא פועל:', error);
      return null;
    })
  : null;

const app = createApp({ config, tvs, watcher, power: config.modules.has('wol') ? { wake, isAwake } : null });

process.on('unhandledRejection', (error) => console.error('שגיאה לא צפויה', error));

// הדלקת מסך יכולה לקחת יותר מהמגבלה הרגילה של Bun לבקשה.
export default { port: config.port, fetch: app.fetch, websocket, idleTimeout: 120 };
console.log(`השרת פועל בפורט ${config.port}. מודולים: ${[...config.modules].join(', ')}`);
