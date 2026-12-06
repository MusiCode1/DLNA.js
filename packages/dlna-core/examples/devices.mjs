// Lists the devices on the network.
import { discover } from 'dlna.js';

for await (const device of discover()) {
  console.log(device.name, device.address, device.isRenderer ? '(player)' : '(media server)');
}
