// Lists a folder:  node browse.mjs <server name> [folder id]
import { find } from './find.mjs';

const [name = '', folder] = process.argv.slice(2);
const server = await find(name, (device) => device.isServer);
for await (const item of server.browse(folder)) console.log(item.id.padEnd(12), item.kind.padEnd(7), item.title);
